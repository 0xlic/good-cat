use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

#[test]
fn workspace_create_stays_inside_local_home() {
    let unrelated = tempfile::tempdir().unwrap();
    let cli = env!("CARGO_BIN_EXE_good-cat");
    let result = Command::new(cli)
        .current_dir(unrelated.path())
        .args(["workspace", "create", "--json"])
        .output()
        .unwrap();
    assert!(result.status.success());
    let value: Value = serde_json::from_slice(&result.stdout).unwrap();
    let workspace = PathBuf::from(value["workspace_absolute"].as_str().unwrap());
    let expected = unrelated.path().join(".good-cat/workspaces");
    assert!(workspace.starts_with(expected.canonicalize().unwrap()));
    let relative = PathBuf::from(value["workspace"].as_str().unwrap());
    assert_eq!(relative.file_name(), workspace.file_name());
    let suffix = Path::new(".good-cat")
        .join("workspaces")
        .join(workspace.file_name().unwrap());
    assert!(relative.ends_with(suffix));
    assert_eq!(fs::read_dir(unrelated.path()).unwrap().count(), 1);
    fs::remove_dir_all(workspace).unwrap();
}

#[test]
fn missing_workspace_does_not_fall_back_to_cwd() {
    let unrelated = tempfile::tempdir().unwrap();
    let result = Command::new(env!("CARGO_BIN_EXE_good-cat"))
        .current_dir(unrelated.path())
        .args(["current-script", "--json"])
        .output()
        .unwrap();
    assert!(!result.status.success());
    let value: Value = serde_json::from_slice(&result.stdout).unwrap();
    assert!(value["error"].as_str().unwrap().contains("--workspace"));
    assert_eq!(fs::read_dir(unrelated.path()).unwrap().count(), 1);
    assert!(unrelated.path().join(".good-cat").is_dir());
}
