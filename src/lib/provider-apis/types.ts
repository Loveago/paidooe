export type ProviderType =
  | "MANUAL"
  | "TOPUPGH"
  | "TSKCONNECT"
  | "GHCONNECT"
  | "BIGWINDATA"
  | "BIGWIN_TELECEL"
  | (string & {});

export interface TopUpGhConfig {
  enabled: boolean;
  apiKey: string;
  apiSecret: string;
  baseUrl: string;
  numberVerificationEnabled: boolean;
  dispatchDelayMinutes: number;
}

export interface TskconnectConfig {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
  webhookSecret: string;
  numberVerificationEnabled: boolean;
}

export interface GhconnectConfig {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
}

export interface BigwindataBundle {
  id: number;
  network_code: string;
  label: string;
  capacity_gb: number;
  price?: number | string;
  available?: boolean;
  [key: string]: unknown;
}

export interface BigwindataConfig {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
  webhookSecret: string;
}

export interface BigwinTelecelConfig {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
}

export interface TskconnectPackage {
  id: string;
  network: string;
  name: string;
  dataGb: number;
  price: number;
  currency: string;
  available: boolean;
}

export interface ProviderRoutingConfig {
  enabled: boolean; // Master switch: if false, everything is manual export
  defaultProvider: ProviderType;
  autoDispatch: boolean; // Dispatch immediately on order creation
  networkRoutes: Record<string, ProviderType>; // e.g. { "MTN": "TOPUPGH", "TELECEL": "BIGWIN_TELECEL", ... }
  topupgh: TopUpGhConfig;
  tskconnect: TskconnectConfig;
  ghconnect: GhconnectConfig;
  bigwindata: BigwindataConfig;
  bigwinTelecel: BigwinTelecelConfig;
  customProviders?: Record<string, unknown>;
  [key: string]: any;
}

export interface ProviderDispatchResult {
  success: boolean;
  provider: ProviderType;
  providerReference?: string;
  status?: string;
  price?: number | string;
  error?: string;
  raw?: unknown;
}

export interface NumberVerificationResult {
  validNumbers: string[];
  invalidNumbers: string[];
  raw?: unknown;
}
