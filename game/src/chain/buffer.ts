// El kit de cuentas usa el Buffer de Node como global; el navegador no lo trae. Se importa antes que el kit.
import { Buffer } from 'buffer';
(globalThis as { Buffer?: unknown }).Buffer ??= Buffer;
