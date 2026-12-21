//! Experimental: asks the Claude Code that the user has installed and signed in on this computer.
//!
//! It only starts that program, as it is. Its sign-in and its files are never read, and it runs
//! without tools, so it can answer but not touch anything.

use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;

use serde_json::Value;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

use crate::error::Error;

/// Names that Claude Code gives to the newest model of each family. The first leaves the choice to it.
pub const MODELS: [&str; 4] = ["default", "opus", "sonnet", "haiku"];

/// The program, also in the folders that apps opened from the desktop do not have in their PATH.
fn program() -> Option<PathBuf> {
    if cfg!(debug_assertions)
        && let Some(path) = std::env::var_os("NEXUS_TEST_CLAUDE")
    {
        return Some(path.into()).filter(|p: &PathBuf| p.is_file());
    }
    let home = std::env::home_dir().unwrap_or_default();
    let mut folders: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    folders.extend([home.join(".local/bin"), home.join(".claude/local"), "/opt/homebrew/bin".into(), "/usr/local/bin".into()]);
    if let Some(data) = std::env::var_os("APPDATA") {
        folders.push(PathBuf::from(data).join("npm"));
    }
    let names: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
    folders.iter().filter(|f| f.is_absolute()).flat_map(|f| names.iter().map(|n| f.join(n))).find(|p| p.is_file())
}

async fn run(args: &[&str], input: &str, limit: Duration) -> Result<Vec<u8>, Error> {
    let program = program().ok_or(Error::ClaudeCodeMissing)?;
    let failed = |e: std::io::Error| Error::ClaudeCode(e.to_string());
    let mut command = Command::new(program);
    command.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    // Away from any project, whose settings and instructions it would follow.
    command.current_dir(std::env::temp_dir());
    // Cancelling a request drops this, and stops the program.
    command.kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // Without a console window.
    let mut child = command.spawn().map_err(failed)?;
    let mut stdin = child.stdin.take().expect("it is piped");
    let work = async {
        // It can end without reading everything, and then its answer says why.
        let _ = stdin.write_all(input.as_bytes()).await;
        drop(stdin);
        child.wait_with_output().await
    };
    let output = tokio::time::timeout(limit, work).await.map_err(|_| Error::AiBusy)?.map_err(failed)?;
    if output.stdout.is_empty() {
        let message = String::from_utf8_lossy(&output.stderr);
        return Err(Error::ClaudeCode(message.trim().chars().take(300).collect()));
    }
    Ok(output.stdout)
}

/// Checks that the program is there and has an account.
pub async fn check() -> Result<(), Error> {
    let status = run(&["auth", "status"], "", Duration::from_secs(30)).await?;
    let status: Value = serde_json::from_slice(&status).map_err(|_| Error::ClaudeCodeSignedOut)?;
    if status["loggedIn"] == true { Ok(()) } else { Err(Error::ClaudeCodeSignedOut) }
}

/// Returns the JSON text of the answer.
pub async fn ask(model: &str, system: &str, user: &str, schema: &Value, limit: Duration) -> Result<String, Error> {
    let system = format!("{system}\n\nAnswer only with the JSON object of the schema.");
    let schema = schema.to_string();
    let mut args = vec![
        "-p", "--output-format", "json", "--json-schema", &schema, "--system-prompt", &system,
        // Nothing of the computer: no tools, servers, hooks, instructions or saved conversation.
        "--tools", "", "--strict-mcp-config", "--safe-mode", "--no-session-persistence",
        "--effort", "medium",
    ];
    if model != MODELS[0] {
        args.extend(["--model", model]);
    }
    read_answer(&run(&args, user, limit).await?)
}

fn read_answer(output: &[u8]) -> Result<String, Error> {
    let answer: Value = serde_json::from_slice(output).map_err(|_| Error::AiAnswer)?;
    let text = answer["result"].as_str().unwrap_or_default();
    if answer["is_error"] == true {
        return Err(match answer["api_error_status"].as_u64() {
            Some(401 | 403) => Error::ClaudeCodeSignedOut,
            Some(402 | 429) => Error::AiLimit,
            Some(500..) => Error::AiBusy,
            _ if text.contains("/login") || text.contains("signed in") => Error::ClaudeCodeSignedOut,
            _ if text.contains("limit") => Error::AiLimit,
            _ => Error::ClaudeCode(text.chars().take(300).collect()),
        });
    }
    if answer["structured_output"].is_object() {
        return Ok(answer["structured_output"].to_string());
    }
    // Without it, the model answered in its own words, or declined.
    if text.trim_start().starts_with('{') { Ok(text.into()) } else { Err(Error::AiRefused) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_answers_and_errors() {
        let read = |answer: Value| read_answer(answer.to_string().as_bytes());
        let good = json!({ "is_error": false, "result": "", "structured_output": { "summary": "s" } });
        assert_eq!(read(good).unwrap(), r#"{"summary":"s"}"#);
        assert_eq!(read(json!({ "is_error": false, "result": "{}" })).unwrap(), "{}");
        assert!(matches!(read(json!({ "is_error": false, "result": "No." })), Err(Error::AiRefused)));
        let error = |status: Value, text: &str| read(json!({ "is_error": true, "api_error_status": status, "result": text }));
        assert!(matches!(error(json!(429), ""), Err(Error::AiLimit)));
        assert!(matches!(error(json!(401), ""), Err(Error::ClaudeCodeSignedOut)));
        assert!(matches!(error(json!(null), "Not logged in · Please run /login"), Err(Error::ClaudeCodeSignedOut)));
        assert!(matches!(error(json!(null), "You've hit your session limit"), Err(Error::AiLimit)));
        assert!(matches!(read_answer(b"hola"), Err(Error::AiAnswer)));
    }
}
