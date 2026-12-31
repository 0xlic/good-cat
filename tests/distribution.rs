use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .to_owned()
}

#[test]
fn required_skill_resources_are_readable_without_duplicate_script() {
    let skill = root().join("skill/good-cat");
    for path in ["SKILL.md", "scripts/install.sh", "scripts/install.ps1"] {
        let text = fs::read_to_string(skill.join(path)).unwrap();
        assert!(!text.is_empty());
    }
    let root_script = fs::read_to_string(root().join("good-cat.js")).unwrap();
    assert!(!root_script.is_empty());
    assert!(
        !skill.join("assets/good-cat.js").exists(),
        "good-cat.js must live only at repository root to avoid duplicate copies"
    );
}

#[test]
fn override_script_passes_node_behavior_tests() {
    let output = match Command::new("node").arg(root().join("test.mjs")).output() {
        Ok(output) => output,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            eprintln!("skipping JavaScript behavior test: node is not installed");
            return;
        }
        Err(error) => panic!("failed to run node: {error}"),
    };
    assert!(
        output.status.success(),
        "JavaScript behavior test failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn skill_reflects_dynamic_country_grouping_without_speedtest() {
    let text = fs::read_to_string(root().join("skill/good-cat/SKILL.md")).unwrap();
    assert!(text.contains("🤖 OpenAI"));
    assert!(text.contains("✨ Google"));
    assert!(text.contains("Proxy"));
    assert!(text.contains("url-test"));
    assert!(text.contains("hidden: true"));
    assert!(text.contains("Other"));
    assert!(!text.contains("assets/good-cat.js"));
    assert!(!text.contains("speedtest"));
    assert!(!text.contains("controller enable"));
}

#[cfg(unix)]
#[test]
fn bash_bootstrap_parses_and_missing_repo_does_not_download() {
    let script = root().join("skill/good-cat/scripts/install.sh");
    assert!(Command::new("bash")
        .arg("-n")
        .arg(&script)
        .status()
        .unwrap()
        .success());
    let result = Command::new("bash").arg(script).output().unwrap();
    assert!(!result.status.success());
}

#[cfg(windows)]
#[test]
fn powershell_bootstrap_parses_without_execution() {
    // Parse the source only; do not download or change execution policies.
    let script = root().join("skill/good-cat/scripts/install.ps1");
    let result=Command::new("powershell.exe").args(["-NoProfile","-NonInteractive","-Command",
        "$e=$null; $t=$null; [System.Management.Automation.Language.Parser]::ParseFile($env:GOOD_CAT_TEST_SCRIPT,[ref]$t,[ref]$e) | Out-Null; if ($e.Count -gt 0) { $e | Out-String | Write-Error; exit 1 }"])
        .env("GOOD_CAT_TEST_SCRIPT",script).output().unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
}
