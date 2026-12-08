import { withCheckDigit } from './ean13.js';

// Códigos usados por el servidor falso de Open Food Facts y por las pruebas.
export const CODE_FULL = withCheckDigit('841000012345'); // producto completo
export const CODE_PARTIAL = withCheckDigit('841000099999'); // producto sin todos los macros
export const CODE_UNKNOWN = withCheckDigit('841000055555'); // no existe
