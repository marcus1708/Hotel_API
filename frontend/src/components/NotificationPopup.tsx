import { dismissNotification, useNotification } from "../services/notifications";

export default function NotificationPopup() {
  const { current, button } = useNotification();
  if (!current) return null;
  return <div className="modal-backdrop notification-backdrop">
    <section className="modal notification-modal" role="dialog" aria-modal="true" aria-label="Mensagem da API" aria-describedby="notification-message">
      <p id="notification-message">{current.message}</p>
      <button ref={button} className="btn primary" onClick={dismissNotification}>OK</button>
    </section>
  </div>;
}
