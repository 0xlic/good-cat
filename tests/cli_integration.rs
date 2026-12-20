mod managed_update;

use rusqlite::Connection;
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
};

fn run_in(args: &[&str], cwd: &Path) -> Output {
    Command::new(env!("CARGO_BIN_EXE_good-cat"))
        .current_dir(cwd)
        .args(["--home", ".good-cat"])
        .args(args)
        .output()
        .unwrap()
}
fn prepare_home(dir: &Path) {
    let home = dir.join(".good-cat");
    fs::create_dir_all(home.join("state")).unwrap();
    fs::write(home.join(".good-cat-home.json"), r#"{"version":1}"#).unwrap();
}
fn decoded(out: &Output) -> Value {
    serde_json::from_slice(&out.stdout)
        .unwrap_or_else(|_| panic!("non-json output: {}", String::from_utf8_lossy(&out.stdout)))
}
fn fixture() -> (tempfile::TempDir, PathBuf) {
    let dir = tempfile::tempdir().unwrap();
    let db = Connection::open(dir.path().join("database.sqlite")).unwrap();
    db.execute_batch("CREATE TABLE scripts(id INTEGER PRIMARY KEY,label TEXT NOT NULL,last_update_time INTEGER NOT NULL,url TEXT,\"order\" INTEGER); CREATE TABLE profiles(id INTEGER PRIMARY KEY,extend_type TEXT,script_id INTEGER); INSERT INTO profiles VALUES(123,'standard',NULL);").unwrap();
    let path = dir.path().join("shared_preferences.json");
    fs::write(&path,serde_json::to_vec(&json!({"flutter.config":json!({"currentProfileId":123,"patchClashConfig":{"external-controller":"","secret":"integration-private-secret","other":true}}).to_string(),"untouched":true})).unwrap()).unwrap();
    (dir, path)
}
fn args_for(dir: &Path, prefs: &Path) -> Vec<String> {
    vec![
        "--support-dir".into(),
        dir.to_str().unwrap().into(),
        "--preferences".into(),
        prefs.to_str().unwrap().into(),
    ]
}
fn run_owned(args: &[String], cwd: &Path) -> Output {
    run_in(&args.iter().map(String::as_str).collect::<Vec<_>>(), cwd)
}

#[test]
fn inspect_never_writes_or_leaks_secret() {
    let (dir, prefs) = fixture();
    let original = fs::read(&prefs).unwrap();
    let db = fs::read(dir.path().join("database.sqlite")).unwrap();
    let mut args = args_for(dir.path(), &prefs);
    args.push("inspect".into());
    let out = run_owned(&args, dir.path());
    assert!(out.status.success(), "{:?}", decoded(&out));
    assert!(!String::from_utf8_lossy(&out.stdout).contains("integration-private-secret"));
    assert_eq!(fs::read(&prefs).unwrap(), original);
    assert_eq!(fs::read(dir.path().join("database.sqlite")).unwrap(), db);
}

#[test]
fn install_plan_does_not_mutate_database_or_register() {
    let (dir, prefs) = fixture();
    let script = dir.path().join("generated.js");
    fs::write(&script, "function main(config) {return config;}").unwrap();
    let mut args = args_for(dir.path(), &prefs);
    args.extend([
        "install".into(),
        "--name".into(),
        "good-cat-订阅简称".into(),
        "--script".into(),
        script.to_str().unwrap().into(),
        "--activate-current".into(),
    ]);
    let out = run_owned(&args, dir.path());
    assert!(out.status.success());
    let result = decoded(&out);
    assert_eq!(result["status"], "confirmation_required");
    assert_eq!(result["activate_profile"], 123);
    assert!(good_cat::install::is_managed_name(
        result["name"].as_str().unwrap()
    ));
    assert_eq!(result["name"], "good-cat-订阅简称");
    let db = Connection::open(dir.path().join("database.sqlite")).unwrap();
    assert_eq!(
        db.query_row("SELECT count(*) FROM scripts", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        0
    );
    assert!(!dir.path().join("scripts").exists());
}

#[test]
fn unresolved_install_journal_blocks_mutations_before_process_control() {
    let (dir, prefs) = fixture();
    let script = dir.path().join("generated.js");
    fs::write(&script, "function main(c){return c;}").unwrap();
    prepare_home(dir.path());
    fs::write(dir.path().join(".good-cat/state/install.json"), "{}").unwrap();
    let before = fs::read(&prefs).unwrap();
    let mut args = args_for(dir.path(), &prefs);
    args.extend([
        "install".into(),
        "--name".into(),
        "good-cat-test".into(),
        "--apply".into(),
        "--script".into(),
        script.to_str().unwrap().into(),
    ]);
    let out = run_owned(&args, dir.path());
    assert!(!out.status.success());
    let value = decoded(&out);
    assert_eq!(value["status"], "error");
    assert!(value["error"].as_str().unwrap().contains("recover"));
    assert_eq!(fs::read(prefs).unwrap(), before);
}
