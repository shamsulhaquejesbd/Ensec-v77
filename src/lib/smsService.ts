/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Ensec ERP - SMS Gateway Integration & Communication Service
 * All SMS API keys remain strictly on the server (/api/sms/send).
 */

import { SMSGatewaySettings, SMSLog } from '../types/installment.ts';

export interface SendSMSParams {
  recipientPhone: string;
  recipientName: string;
  message: string;
  templateCode?: string;
  ruleId?: string;
  planId?: string;
  agreementNo?: string;
  gatewaySettings: SMSGatewaySettings;
  authHeaders?: Record<string, string>;
}

export interface SendSMSResult {
  success: boolean;
  status: 'Sent' | 'Delivered' | 'Failed';
  gatewayResponse: string;
  log: SMSLog;
}

let smsAuthHeadersGetter: () => Record<string, string> = () => ({});

export function registerSmsAuthHeadersGetter(getter: () => Record<string, string>) {
  smsAuthHeadersGetter = getter;
}

/**
 * Validate and format Bangladesh mobile phone number
 * Accepts formats like: 01711223344, +8801711223344, 8801711223344, 018-12345678
 */
export function formatBDPhoneNumber(phone: string): { isValid: boolean; formatted: string; raw: string } {
  if (!phone) return { isValid: false, formatted: '', raw: '' };

  let cleaned = phone.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+88')) {
    cleaned = cleaned.substring(3);
  } else if (cleaned.startsWith('880')) {
    cleaned = cleaned.substring(2);
  }

  const bdMobileRegex = /^01[3-9]\d{8}$/;
  const isValid = bdMobileRegex.test(cleaned);

  return {
    isValid,
    formatted: isValid ? `+88${cleaned}` : phone,
    raw: cleaned,
  };
}

/**
 * Compile template with contextual values
 */
export function compileTemplate(templateBody: string, variables: Record<string, string | number>): string {
  let result = templateBody;
  for (const [key, value] of Object.entries(variables)) {
    const formattedVal = typeof value === 'number' ? value.toLocaleString('en-IN') : String(value || '');
    result = result.replaceAll(`{${key}}`, formattedVal);
  }
  return result;
}

/**
 * Generate direct WhatsApp link for manual or Web dispatch
 */
export function generateWhatsAppLink(phone: string, text: string): string {
  const { raw, isValid } = formatBDPhoneNumber(phone);
  const targetNumber = isValid ? `88${raw}` : phone.replace(/[^\d]/g, '');
  return `https://wa.me/${targetNumber}?text=${encodeURIComponent(text)}`;
}

/**
 * Dispatch SMS through the server-side proxy (/api/sms/send).
 * Gateway API keys are read strictly from server environment variables and never exposed to the browser.
 */
export async function sendSMSViaGateway(params: SendSMSParams): Promise<SendSMSResult> {
  const {
    recipientPhone,
    recipientName,
    message,
    templateCode,
    ruleId,
    planId,
    agreementNo,
    gatewaySettings,
    authHeaders,
  } = params;

  const { isValid, formatted } = formatBDPhoneNumber(recipientPhone);

  const baseLog: SMSLog = {
    id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    recipientPhone: formatted || recipientPhone,
    recipientName,
    message,
    templateCode,
    ruleId,
    planId,
    agreementNo,
    status: 'Failed',
    gatewayResponse: '',
    sentAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    retryCount: 0,
  };

  if (!isValid) {
    baseLog.status = 'Failed';
    baseLog.gatewayResponse = 'Invalid Bangladesh Mobile Number format. Expected 01XXXXXXXXX';
    return {
      success: false,
      status: 'Failed',
      gatewayResponse: baseLog.gatewayResponse,
      log: baseLog,
    };
  }

  try {
    const mergedHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...smsAuthHeadersGetter(),
      ...(authHeaders || {}),
    };

    const response = await fetch('/api/sms/send', {
      method: 'POST',
      headers: mergedHeaders,
      credentials: 'include',
      body: JSON.stringify({
        recipientPhone,
        recipientName,
        message,
        provider: gatewaySettings.provider,
        apiUrl: gatewaySettings.apiUrl,
        senderId: gatewaySettings.senderId,
      }),
    });

    const data = await response.json().catch(() => ({}));
    const gatewayMsg =
      data?.gatewayResponse ||
      data?.error ||
      (response.ok ? 'SMS dispatched via server gateway.' : `Server HTTP Error ${response.status}`);

    if (response.ok && data?.success) {
      baseLog.status = 'Delivered';
      baseLog.gatewayResponse = gatewayMsg;
      return {
        success: true,
        status: 'Delivered',
        gatewayResponse: gatewayMsg,
        log: baseLog,
      };
    }

    baseLog.status = 'Failed';
    baseLog.gatewayResponse = gatewayMsg;
    return {
      success: false,
      status: 'Failed',
      gatewayResponse: gatewayMsg,
      log: baseLog,
    };
  } catch (err: any) {
    baseLog.status = 'Failed';
    baseLog.gatewayResponse = `Network / Dispatch Error: ${err?.message || 'Connection failed'}`;
    return {
      success: false,
      status: 'Failed',
      gatewayResponse: baseLog.gatewayResponse,
      log: baseLog,
    };
  }
}
