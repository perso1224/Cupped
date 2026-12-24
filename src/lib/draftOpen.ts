/** Yeni fincan ekranı açık mı (new.tsx bildirir): bildirime, widget'a ya da bağlantıya dokunmak taslağın üstüne gezinmesin. */
let open = false;
export function setDraftOpen(v: boolean) {
  open = v;
}
export function isDraftOpen(): boolean {
  return open;
}
