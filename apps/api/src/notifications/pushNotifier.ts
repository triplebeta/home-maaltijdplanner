import webPush from "web-push";
import { StoredPushSubscription } from "../planning/types";

export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

export interface PushNotifier {
  readonly publicKey: string | null;
  /** Returns false when the subscription is gone and should be removed. */
  send(subscription: StoredPushSubscription, message: PushMessage): Promise<boolean>;
}

export class DisabledPushNotifier implements PushNotifier {
  readonly publicKey = null;
  async send(): Promise<boolean> {
    return true;
  }
}

export class WebPushNotifier implements PushNotifier {
  constructor(
    readonly publicKey: string,
    privateKey: string,
    contactSubject: string,
  ) {
    webPush.setVapidDetails(contactSubject, publicKey, privateKey);
  }

  async send(subscription: StoredPushSubscription, message: PushMessage): Promise<boolean> {
    try {
      await webPush.sendNotification(
        { endpoint: subscription.endpoint, keys: subscription.keys },
        JSON.stringify(message),
        { timeout: 10_000 },
      );
      return true;
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) return false;
      console.error(`Push delivery failed for member ${subscription.memberId} with status ${statusCode ?? "unknown"}`);
      return true;
    }
  }
}
