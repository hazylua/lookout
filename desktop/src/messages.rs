use std::sync::LazyLock;

use serde::Deserialize;

const ENGLISH: &str = include_str!("../locales/en.json");

pub static MESSAGES: LazyLock<Messages> =
    LazyLock::new(|| serde_json::from_str(ENGLISH).expect("the tests read this file"));

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Messages {
    pub tray: Tray,
    pub errors: Errors,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Tray {
    pub open: String,
    pub start_with_windows: String,
    pub quit: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Errors {
    pub port_taken: String,
    pub webview_missing: String,
    pub failed: String,
}

pub fn fill(text: &str, values: &[(&str, &str)]) -> String {
    values
        .iter()
        .fold(text.to_owned(), |text, (name, value)| text.replace(&format!("{{{name}}}"), value))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_message() {
        assert_eq!(MESSAGES.tray.quit, "Quit");
    }

    #[test]
    fn fills_in_the_values() {
        assert_eq!(fill("{a} and {b}", &[("a", "one"), ("b", "two")]), "one and two");
    }
}
