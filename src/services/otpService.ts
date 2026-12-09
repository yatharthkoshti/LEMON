import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  ConfirmationResult,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithPhoneNumber,
  signInWithPopup,
  User
} from 'firebase/auth';
import { auth } from '../config/firebase';

let activeConfirmationResult: ConfirmationResult | null = null;
let nativeVerificationId: string | null = null;
let recaptchaVerifier: RecaptchaVerifier | null = null;

function ensureRecaptcha(containerId = 'recaptcha-container'): RecaptchaVerifier {
  if (recaptchaVerifier) return recaptchaVerifier;
  if (typeof document !== 'undefined' && !document.getElementById(containerId)) {
    const el = document.createElement('div');
    el.id = containerId;
    el.style.display = 'none';
    document.body.appendChild(el);
  }
  recaptchaVerifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  return recaptchaVerifier;
}

export function resetRecaptcha(): void {
  if (recaptchaVerifier) {
    try {
      recaptchaVerifier.clear();
    } catch {
      // ignore
    }
    recaptchaVerifier = null;
  }
}

export async function signInWithGoogleAuth(): Promise<{
  success: boolean;
  user?: User;
  email?: string;
  uid?: string;
  error?: string;
}> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await FirebaseAuthentication.signInWithGoogle();
      const idToken = res.credential?.idToken;
      if (idToken) {
        const cred = GoogleAuthProvider.credential(idToken);
        const fbRes = await signInWithCredential(auth, cred);
        return {
          success: true,
          user: fbRes.user,
          email: fbRes.user.email || res.user?.email || '',
          uid: fbRes.user.uid
        };
      }
      if (res.user) {
        return {
          success: true,
          email: res.user.email || '',
          uid: res.user.uid
        };
      }
      return { success: false, error: 'Google sign-in did not return credentials' };
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    return {
      success: true,
      user: result.user,
      email: result.user.email || '',
      uid: result.user.uid
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Google Sign-In failed'
    };
  }
}

export async function sendOtp(phone: string): Promise<{ success: boolean; error?: string }> {
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  if (cleanPhone.length !== 10) {
    return { success: false, error: 'Invalid 10-digit mobile number' };
  }
  const e164 = `+91${cleanPhone}`;

  try {
    if (Capacitor.isNativePlatform()) {
      nativeVerificationId = null;
      const result = await FirebaseAuthentication.signInWithPhoneNumber({
        phoneNumber: e164
      });
      // Plugin handles verificationId via event or immediate resolution depending on version
      if ((result as unknown as { verificationId?: string })?.verificationId) {
        nativeVerificationId = (result as unknown as { verificationId: string }).verificationId;
      }
      return { success: true };
    }

    const verifier = ensureRecaptcha();
    activeConfirmationResult = await signInWithPhoneNumber(auth, e164, verifier);
    return { success: true };
  } catch (err: unknown) {
    resetRecaptcha();
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to send OTP via Firebase'
    };
  }
}

export async function verifyOtpCode(
  phone: string,
  code: string
): Promise<{ success: boolean; error?: string }> {
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const cleanCode = code.trim();
  if (cleanPhone.length !== 10 || !/^\d{6}$/.test(cleanCode)) {
    return { success: false, error: 'Enter a valid 6-digit OTP' };
  }

  try {
    if (Capacitor.isNativePlatform() && nativeVerificationId) {
      await FirebaseAuthentication.confirmVerificationCode({
        verificationId: nativeVerificationId,
        verificationCode: cleanCode
      });
      return { success: true };
    }

    if (!activeConfirmationResult) {
      return { success: false, error: 'OTP session expired. Please resend OTP.' };
    }

    await activeConfirmationResult.confirm(cleanCode);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Invalid or expired OTP'
    };
  }
}
