//! Profile: el nombre y la bio con los que un jugador quiere que lo vean los demás.
//!
//! - **Cada quien escribe solo lo suyo.** La wallet firma, y puede cambiarlo o borrarlo cuando quiera.
//! - **Sin administrador.** No guarda dinero, no se puede actualizar y nadie puede tocar un perfil ajeno.
//! - **El nombre no identifica a nadie.** Dos jugadores pueden usar el mismo: lo único único es la dirección.
//! - Borrar quita el perfil del contrato, pero el historial de una red pública no se borra.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Env, String,
};

const TTL: u32 = 17_280 * 30;
/// en bytes: 24 y 160 letras de hasta 4 bytes
pub const MAX_NAME: u32 = 96;
pub const MAX_BIO: u32 = 640;

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Profile {
    pub name: String,
    pub bio: String,
    pub updated: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Profile(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// vacío, demasiado largo o con caracteres de control
    BadName = 1,
    BadBio = 2,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Saved {
    #[topic]
    pub player: Address,
    pub name: String,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Cleared {
    #[topic]
    pub player: Address,
}

/// cabe en `max` bytes y no lleva saltos de línea ni otros caracteres de control
fn plain(text: &String, max: u32) -> bool {
    if text.len() > max {
        return false;
    }
    let mut buf = [0u8; MAX_BIO as usize];
    let used = &mut buf[..text.len() as usize];
    text.copy_into_slice(used);
    used.iter().all(|b| *b >= 0x20 && *b != 0x7f)
}

#[contract]
pub struct ProfileBook;

#[contractimpl]
impl ProfileBook {
    /// guarda o cambia el perfil de quien firma
    pub fn set(env: Env, player: Address, name: String, bio: String) -> Result<(), Error> {
        player.require_auth();
        if name.is_empty() || !plain(&name, MAX_NAME) {
            return Err(Error::BadName);
        }
        if !plain(&bio, MAX_BIO) {
            return Err(Error::BadBio);
        }
        let key = Key::Profile(player.clone());
        env.storage().persistent().set(
            &key,
            &Profile {
                name: name.clone(),
                bio,
                updated: env.ledger().timestamp(),
            },
        );
        env.storage().persistent().extend_ttl(&key, TTL / 2, TTL);
        env.storage().instance().extend_ttl(TTL / 2, TTL);
        Saved { player, name }.publish(&env);
        Ok(())
    }

    /// borra el perfil de quien firma; si no tenía, no pasa nada
    pub fn clear(env: Env, player: Address) {
        player.require_auth();
        env.storage()
            .persistent()
            .remove(&Key::Profile(player.clone()));
        Cleared { player }.publish(&env);
    }

    pub fn get(env: Env, player: Address) -> Option<Profile> {
        env.storage().persistent().get(&Key::Profile(player))
    }
}

#[cfg(test)]
mod test;
