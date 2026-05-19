export function showBrowserNotification(
  title: string,
  options: {
    body?: string;
    icon?: string;
    onClick?: () => void;
  }
): void {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }

  const notification = new Notification(title, {
    body: options.body,
    icon: options.icon || '/favicon.ico',
    silent: true,
  });

  if (options.onClick) {
    notification.onclick = () => {
      window.focus();
      options.onClick!();
      notification.close();
    };
  }
}
