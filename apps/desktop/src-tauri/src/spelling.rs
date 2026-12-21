//! Spell checking without a connection, with Hunspell dictionaries that come with the app.

use std::collections::HashSet;
use std::sync::OnceLock;

use spellbook::Dictionary;
use tauri::State;

use crate::db::Db;
use crate::error::Error;

/// Words that the user added, one per line.
const OWN_WORDS: &str = "spelling_words";
const MAX_SUGGESTIONS: usize = 6;

struct Language {
    code: &'static str,
    aff: &'static str,
    dic: &'static str,
    /// Filled on first use: reading a dictionary takes a moment.
    loaded: OnceLock<Dictionary>,
}

macro_rules! languages {
    ($($code:literal),*) => {
        [$(Language {
            code: $code,
            aff: include_str!(concat!("../../node_modules/dictionary-", $code, "/index.aff")),
            dic: include_str!(concat!("../../node_modules/dictionary-", $code, "/index.dic")),
            loaded: OnceLock::new(),
        }),*]
    };
}
static LANGUAGES: [Language; 6] = languages!["es", "ca", "en", "en-gb", "fr", "pt-pt"];

fn dictionary(code: &str) -> Result<&'static Dictionary, Error> {
    let language = LANGUAGES.iter().find(|l| l.code == code).ok_or(Error::NoDictionary)?;
    Ok(language.loaded.get_or_init(|| {
        Dictionary::new(language.aff, language.dic).expect("the tests read every dictionary")
    }))
}

fn own_words(db: &Db) -> Result<HashSet<String>, Error> {
    let words = db.get_setting(OWN_WORDS)?.unwrap_or_default();
    Ok(words.lines().map(str::to_lowercase).collect())
}

/// Which of these words are not in the dictionary.
fn misspelled(dictionary: &Dictionary, own: &HashSet<String>, words: Vec<String>) -> Vec<String> {
    let known = |word: &str| dictionary.check(word) || own.contains(&word.to_lowercase());
    words.into_iter().filter(|w| !known(w) && !w.split('-').all(known)).collect()
}

#[tauri::command(async)]
pub fn check_spelling(db: State<'_, Db>, language: &str, words: Vec<String>) -> Result<Vec<String>, Error> {
    Ok(misspelled(dictionary(language)?, &own_words(&db)?, words))
}

#[tauri::command(async)]
pub fn suggest_spelling(language: &str, word: &str) -> Result<Vec<String>, Error> {
    let mut found = Vec::new();
    dictionary(language)?.suggest(word, &mut found);
    found.truncate(MAX_SUGGESTIONS);
    Ok(found)
}

#[tauri::command(async)]
pub fn learn_word(db: State<'_, Db>, word: &str) -> Result<(), Error> {
    let mut words: Vec<_> = own_words(&db)?.into_iter().chain([word.trim().to_lowercase()]).collect();
    words.sort();
    words.dedup();
    db.set_setting(OWN_WORDS, &words.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wrong(language: &str, text: &str) -> Vec<String> {
        let words = text.split_whitespace().map(str::to_owned).collect();
        misspelled(dictionary(language).unwrap(), &HashSet::from(["nexus".into()]), words)
    }

    #[test]
    fn every_dictionary_knows_its_language() {
        for (language, text, bad) in [
            ("es", "Mañana iremos a las montañas físico-químico Nexus", "montanya"),
            ("ca", "Demà anirem a la muntanya amb els amics", "muntaña"),
            ("en", "The color of the mountains", "colour"),
            ("en-gb", "The colour of the mountains", "mountians"),
            ("fr", "Demain nous irons à la montagne", "montagnne"),
            ("pt-pt", "Amanhã vamos para a montanha", "montanhha"),
        ] {
            assert_eq!(wrong(language, &format!("{text} {bad}")), [bad], "{language}");
        }
        assert!(dictionary("xx").is_err());
    }

    #[test]
    fn suggests_the_right_word() {
        assert!(suggest_spelling("es", "exelente").unwrap().contains(&"excelente".into()));
        assert!(suggest_spelling("es", "camion").unwrap().contains(&"camión".into()));
        assert!(suggest_spelling("es", "vurro").unwrap().contains(&"burro".into()));
    }
}
