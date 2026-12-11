// src/services/customers.api.js
import { api } from "./api";

// bookingId: une el contacto a la reserva antes de pagar (si no termina de
// pagar, el sistema puede avisar y escribirle).
export function upsertCustomer({ name, email, phone, bookingId }) {
  return api.post("/api/customers", {
    name,
    email,
    phone,
    bookingId,
  });
}
