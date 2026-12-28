use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke};
use soroban_sdk::IntoVal;

fn setup(env: &Env) -> (ProfileBookClient<'_>, Address) {
    env.ledger().set_timestamp(1_000);
    (
        ProfileBookClient::new(env, &env.register(ProfileBook, ())),
        Address::generate(env),
    )
}
fn s(env: &Env, t: &str) -> String {
    String::from_str(env, t)
}

#[test]
fn saves_changes_and_clears() {
    let env = Env::default();
    env.mock_all_auths();
    let (c, ana) = setup(&env);
    assert_eq!(c.get(&ana), None);
    c.set(&ana, &s(&env, "Capitana Ñu 🚀"), &s(&env, ""));
    assert_eq!(
        c.get(&ana),
        Some(Profile {
            name: s(&env, "Capitana Ñu 🚀"),
            bio: s(&env, ""),
            updated: 1_000
        })
    );
    c.set(&ana, &s(&env, "Vega"), &s(&env, "Hola"));
    assert_eq!(c.get(&ana).unwrap().bio, s(&env, "Hola"));
    assert_eq!(c.get(&Address::generate(&env)), None);
    c.clear(&ana);
    c.clear(&ana);
    assert_eq!(c.get(&ana), None);
}

#[test]
fn limits() {
    let env = Env::default();
    env.mock_all_auths();
    let (c, ana) = setup(&env);
    let (ok, long) = ([b'a'; MAX_BIO as usize], [b'a'; MAX_BIO as usize + 1]);
    let text = |b: &[u8]| String::from_bytes(&env, b);
    c.set(&ana, &text(&ok[..MAX_NAME as usize]), &text(&ok));
    for bad in [
        text(b""),
        text(&ok[..MAX_NAME as usize + 1]),
        text(&long),
        text(b"a\nb"),
        text(b"a\x7f"),
    ] {
        assert_eq!(c.try_set(&ana, &bad, &text(b"")), Err(Ok(Error::BadName)));
    }
    for bad in [text(&long), text(b"a\0b")] {
        assert_eq!(c.try_set(&ana, &text(b"Ana"), &bad), Err(Ok(Error::BadBio)));
    }
}

#[test]
fn nobody_writes_for_someone_else() {
    let env = Env::default();
    let (c, ana) = setup(&env);
    let eva = Address::generate(&env);
    let (name, bio) = (s(&env, "Ana"), s(&env, ""));
    assert!(c.try_set(&ana, &name, &bio).is_err());
    // la firma de Eva no sirve para el perfil de Ana
    let args = (ana.clone(), name.clone(), bio.clone()).into_val(&env);
    let by_eva = [MockAuth {
        address: &eva,
        invoke: &MockAuthInvoke {
            contract: &c.address,
            fn_name: "set",
            args,
            sub_invokes: &[],
        },
    }];
    assert!(c.mock_auths(&by_eva).try_set(&ana, &name, &bio).is_err());
    assert!(c.try_clear(&ana).is_err());
    assert_eq!(c.get(&ana), None);
}
