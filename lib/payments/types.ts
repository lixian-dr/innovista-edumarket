export type Channel = 'mpesa' | 'mixx' | 'airtel' | 'halopesa';
export const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'mpesa', label: 'M-Pesa' },
  { id: 'mixx', label: 'Mixx by Yas' },
  { id: 'airtel', label: 'Airtel Money' },
  { id: 'halopesa', label: 'HaloPesa' },
];

export type ProviderPaymentStatus = 'pending' | 'succeeded' | 'failed';

export interface CollectionRequest {
  paymentId: string;
  amountTzs: number;
  currency: 'TZS';
  msisdn: string;
  channel: Channel;
  description: string;
}

export interface CollectionResult {
  providerReference: string;
  status: 'pending' | 'failed';
  failureReason?: string;
}

/** A callback whose signature has been verified. Its status is NOT trusted on its own. */
export interface VerifiedEvent {
  eventId: string;
  providerReference: string;
  claimedStatus: ProviderPaymentStatus;
  payload: unknown;
}

/** The provider's own answer to "what happened to this payment?" — the source of truth. */
export interface ProviderStatus {
  status: ProviderPaymentStatus;
  amountTzs: number;
  currency: string;
  failureReason?: string;
}

/**
 * One implementation per payment aggregator. Only the sandbox exists until Innovista Prime
 * chooses a provider; a real adapter must be written from that provider's official docs.
 */
export interface PaymentProvider {
  readonly name: string;
  /** True for providers that move no real money. The UI labels such payments as tests. */
  readonly isTest: boolean;
  initiateCollection(req: CollectionRequest): Promise<CollectionResult>;
  /** Returns null when the signature (or any authenticity check) fails. */
  verifyWebhook(headers: Headers, rawBody: string): Promise<VerifiedEvent | null>;
  queryStatus(providerReference: string): Promise<ProviderStatus>;
}
