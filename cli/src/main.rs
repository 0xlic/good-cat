use anyhow::{anyhow, bail, Context, Result};
use clap::{Args, Parser, Subcommand};
use good_cat::{
    install, local,
    platform::{self, Preferences},
    update, workspace,
};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};

#[derive(Parser)]
#[command(
    name = "good-cat",
    version,
    about = "FlClash 覆写脚本安装与受管更新工具；默认只预览有副作用的操作"
)]
struct Cli {
    #[arg(long, global = true)]
    json: bool,
    #[arg(long, global = true)]
    support_dir: Option<PathBuf>,
    #[arg(long, global = true, default_value = local::DEFAULT_HOME, help = "Agent 当前目录内的本地数据根目录")]
    home: PathBuf,
    #[arg(long, global = true, help = "workspace create 返回的工作区路径")]
    workspace: Option<PathBuf>,
    #[arg(
        long,
        global = true,
        help = "仅用于文件式设置/测试；macOS 默认通过 CFPreferences 读写"
    )]
    preferences: Option<PathBuf>,
    #[arg(long, global = true)]
    app: Option<PathBuf>,
    #[arg(long, global=true, default_value_t=20, value_parser=clap::value_parser!(u64).range(1..=300))]
    lifecycle_timeout: u64,
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    Workspace {
        #[command(subcommand)]
        command: WorkspaceCommand,
    },
    Inspect,
    Install(InstallArgs),
    CurrentScript,
    Update(UpdateArgs),
    Recover {
        #[arg(long)]
        apply: bool,
    },
}

#[derive(Subcommand)]
enum WorkspaceCommand {
    Create,
}

#[derive(Args)]
struct InstallArgs {
    #[arg(long, help = "默认工作区内的 good-cat.generated.js")]
    script: Option<PathBuf>,
    #[arg(
        long,
        help = "由 Agent 根据当前订阅名称精简命名，例如 good-cat-订阅简称"
    )]
    name: Option<String>,
    #[arg(long)]
    apply: bool,
    #[arg(long, conflicts_with_all = ["activate_current", "register_only"])]
    activate_profile: Option<i64>,
    #[arg(long, conflicts_with_all = ["activate_profile", "register_only"], help="显式关联当前订阅（默认行为）")]
    activate_current: bool,
    #[arg(long, conflicts_with_all = ["activate_profile", "activate_current"], help="只注册，不关联任何订阅")]
    register_only: bool,
    #[arg(long)]
    start: bool,
}

#[derive(Args)]
struct UpdateArgs {
    #[arg(long, help = "默认工作区内的 good-cat.generated.js")]
    script: Option<PathBuf>,
    #[arg(long)]
    apply: bool,
}

fn current_profile(preferences: &Preferences) -> Result<i64> {
    preferences
        .load()?
        .get("currentProfileId")
        .and_then(Value::as_i64)
        .context("无法读取当前配置 ID")
}

fn output(value: &Value) {
    println!(
        "{}",
        serde_json::to_string_pretty(value).expect("serializable JSON")
    );
}

fn prefs(cli: &Cli, support: &Path) -> Preferences {
    Preferences {
        path: cli.preferences.clone(),
        support: support.to_owned(),
    }
}

fn install_pending(support: &Path) -> PathBuf {
    install::pending_install_path(support)
}

fn with_stopped<F>(
    cli: &Cli,
    support: &Path,
    start: bool,
    recovering: &str,
    operation: F,
) -> Result<Value>
where
    F: FnOnce() -> Result<Value>,
{
    let _lock = platform::Lock::acquire(support)?;
    if install_pending(support).exists() && recovering != "install" {
        bail!("存在待恢复的安装，请先 recover --apply；未重启应用");
    }
    let app = platform::app_path(cli.app.as_deref())?;
    let was_running = platform::running()?;
    if let Err(error) = platform::stop(&app, Duration::from_secs(cli.lifecycle_timeout)) {
        let recovery = if was_running {
            platform::start(&app, Duration::from_secs(cli.lifecycle_timeout))
        } else {
            Ok(())
        };
        return Err(match recovery {
            Ok(()) => error,
            Err(restart) => anyhow!("{error:#}; 恢复启动失败：{restart:#}"),
        });
    }
    let result = match platform::running() {
        Ok(false) => operation(),
        Ok(true) => Err(anyhow!("FlClash 意外重新启动，取消修改")),
        Err(error) => Err(error),
    };
    let consistent = result
        .as_ref()
        .err()
        .and_then(|e| e.downcast_ref::<install::RecoveryFailure>())
        .is_none()
        && !install_pending(support).exists();
    if consistent && (was_running || start) {
        if let Err(error) = platform::start(&app, Duration::from_secs(cli.lifecycle_timeout)) {
            return Err(match result {
                Ok(_) => anyhow!("操作已完成，但恢复启动失败：{error:#}"),
                Err(original) => anyhow!("{original:#}; 恢复启动也失败：{error:#}"),
            });
        }
    }
    result
}

fn dispatch(cli: &Cli, home: &Path) -> Result<Value> {
    if let Commands::Workspace {
        command: WorkspaceCommand::Create,
    } = &cli.command
    {
        if cli.workspace.is_some() {
            bail!("创建工作区不接受 --workspace；请保留返回的新路径");
        }
        let mut result = workspace::describe(&workspace::create()?);
        result["layout"] = local::layout(home);
        return Ok(result);
    }

    let support = cli
        .support_dir
        .clone()
        .map(Ok)
        .unwrap_or_else(platform::default_support)?;
    let preferences = prefs(cli, &support);

    match &cli.command {
        Commands::Inspect => {
            let mut summary = platform::enabled_summary(&preferences)?;
            summary["app"] = platform::app_info(cli.app.as_deref())?;
            summary["layout"] = local::layout(home);
            let state = match summary.get("current_profile_id").and_then(Value::as_i64) {
                Some(id) => install::current_state(&support, id)?,
                None => Value::Null,
            };
            summary["current_profile_label"] =
                state.get("profile_label").cloned().unwrap_or(Value::Null);
            summary["current_script"] = state;
            summary["status"] = json!("ok");
            summary["support_dir"] = json!(support);
            summary["pending_install_recovery"] = json!(install_pending(&support).exists());
            Ok(summary)
        }
        Commands::CurrentScript | Commands::Update(_) => {
            let work = workspace::validate(cli.workspace.as_deref().context("需要 --workspace")?)?;
            if install_pending(&support).exists() {
                bail!("存在待恢复的安装，请先 recover --apply");
            }
            let profile_id = current_profile(&preferences)?;
            match &cli.command {
                Commands::CurrentScript => update::export_current(&support, profile_id, &work),
                Commands::Update(args) => {
                    let script = workspace::explicit_or_default(
                        args.script.as_deref(),
                        Some(&work),
                        workspace::SCRIPT,
                    )?;
                    if !args.apply {
                        return update::plan(&support, profile_id, &work, &script);
                    }
                    let mut verified = update::check_plan(&support, profile_id, &work, &script)?;
                    let unchanged = verified
                        .get("source_sha256")
                        .and_then(Value::as_str)
                        .zip(verified.get("destination_sha256").and_then(Value::as_str))
                        .is_some_and(|(source, destination)| source == destination);
                    if unchanged {
                        verified["changed"] = json!(false);
                        verified["status"] = json!("ok");
                        verified["operation"] = json!("update");
                        verified["restarted"] = json!(false);
                        return Ok(verified);
                    }
                    with_stopped(cli, &support, false, "", || {
                        if current_profile(&preferences)? != profile_id {
                            bail!("退出时当前订阅发生变化，请重新导出并预览后再更新");
                        }
                        update::apply(&support, profile_id, &work, &script)
                    })
                }
                _ => unreachable!(),
            }
        }
        Commands::Install(args) => {
            let name = args
                .name
                .clone()
                .context("需要 Agent 根据当前订阅名称通过 --name 命名，无需向用户单独确认名称")?;
            if !install::is_managed_name(&name) {
                bail!("脚本名称必须为 good-cat-订阅简称，后缀以文字或数字开头，最多 80 字符，仅允许文字、数字、点、下划线和连字符；已有用户脚本受保护");
            }
            let script_path = workspace::explicit_or_default(
                args.script.as_deref(),
                cli.workspace.as_deref(),
                workspace::SCRIPT,
            )?;
            if !script_path.is_file() || fs::read(&script_path)?.is_empty() {
                bail!("安装脚本不存在或为空");
            }
            let plan = install::inspect(&support, &name)?;
            if plan
                .get("scripts")
                .and_then(Value::as_array)
                .is_none_or(|scripts| !scripts.is_empty())
            {
                bail!(
                    "安装仅允许新建脚本；已有脚本必须通过 current-script 和 update 按当前订阅更新"
                );
            }
            let activate = if !args.register_only
                && (args.activate_current || args.activate_profile.is_none())
            {
                Some(
                    preferences
                        .load()?
                        .get("currentProfileId")
                        .and_then(Value::as_i64)
                        .context("无法读取当前配置 ID")?,
                )
            } else {
                args.activate_profile
            };
            if !args.apply {
                return Ok(json!({
                    "status": "confirmation_required",
                    "operation": "install",
                    "script": local::display(&script_path),
                    "script_absolute": script_path,
                    "name": name,
                    "may_disconnect": true,
                    "activate_profile": activate,
                    "app": platform::app_info(cli.app.as_deref())?,
                    "plan": plan
                }));
            }
            with_stopped(cli, &support, args.start, "", || {
                if !args.register_only && args.activate_profile.is_none() {
                    let latest = preferences
                        .load()?
                        .get("currentProfileId")
                        .and_then(Value::as_i64);
                    if latest != activate {
                        bail!("退出时当前订阅发生变化，请重新预览后再安装");
                    }
                }
                let mut result = install::register(&support, &script_path, &name, false, activate)?;
                result["status"] = json!("ok");
                result["operation"] = json!("install");
                Ok(result)
            })
        }
        Commands::Recover { apply } => {
            if !apply {
                return Ok(json!({
                    "status": "confirmation_required",
                    "operation": "recover",
                    "may_disconnect": true,
                    "app": platform::app_info(cli.app.as_deref())?
                }));
            }
            with_stopped(cli, &support, false, "install", || {
                let mut result = install::recover(&support)?;
                result["status"] = json!("ok");
                result["operation"] = json!("recover");
                Ok(result)
            })
        }
        Commands::Workspace { .. } => unreachable!(),
    }
}

fn main() {
    let cli = Cli::parse();
    let home = match local::configure(&cli.home) {
        Ok(home) => home,
        Err(error) => {
            output(&json!({"status":"error","error":format!("{error:#}")}));
            std::process::exit(1);
        }
    };
    match dispatch(&cli, &home) {
        Ok(value) => output(&value),
        Err(error) => {
            output(&json!({"status":"error","error":format!("{error:#}")}));
            std::process::exit(1);
        }
    }
}
