/** Error con código HTTP para las rutas de la API. */
export class AIError extends Error {
    constructor(message, status = 500) {
        super(message);
        this.status = status;
    }
}
