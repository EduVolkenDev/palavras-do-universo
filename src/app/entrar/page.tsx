"use client";

import { ArrowLeft, KeyRound, Loader2, Lock, Mail, UserPlus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import ExistingSessionGate from "@/components/ExistingSessionGate";
import { useI18n } from "@/components/I18nProvider";
import { DEFAULT_AUTH_REDIRECT, buildAuthCallbackUrl, sanitizeAuthRedirect } from "@/lib/auth/redirect";
import { usePasskeySupport } from "@/lib/auth/passkeys";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  getProductCardPrice,
  getPricingPlanPrice,
  productCards,
  pricingPlans,
} from "@/lib/product/catalog";
import { formatProductPrice, resolveProductCurrency } from "@/lib/product/pricing";
import { PDU_ASSETS } from "@/lib/pdu-assets";
import { PDU_ASSET_STORIES } from "@/lib/pdu-asset-stories";
import { PduAssetStory } from "@/components/PduAssetStory";

type AuthMode =
  | "login"
  | "access-code"
  | "signup"
  | "forgot"
  | "verify-email"
  | "verify-access-code"
  | "verify-recovery"
  | "reset-password";
type FormState = "idle" | "sending" | "sent" | "error" | "success";
type OAuthProvider = "google" | "apple";

const PASSWORD_MIN_LENGTH = 8;

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.9 6.1-15z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z" />
      <path fill="#FBBC05" d="M12.6 27.7a12 12 0 0 1 0-7.4V15H5.8a20 20 0 0 0 0 18l6.8-5.3z" />
      <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.8 15l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg viewBox="0 0 384 512" className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M318.7 268c-.2-36.7 30-54.3 31.4-55.1-17.1-25-43.7-28.4-53.1-28.8-22.6-2.3-44.1 13.3-55.5 13.3-11.5 0-29.1-13-47.9-12.7-24.6.4-47.3 14.3-59.8 36.2-25.5 44.2-6.5 109.3 18.3 145 12.1 17.4 26.6 36.9 45.6 36.2 18.3-.7 25.2-11.8 47.3-11.8s28.3 11.8 47.7 11.5c19.7-.4 32.2-17.7 44.2-35.2 13.9-20.3 19.6-40.1 19.9-41.1-.4-.2-38.1-14.6-38.1-57.5zM282.5 159.4c10.1-12.1 16.9-29 15-45.9-14.5.6-32.1 9.7-42.5 21.8-9.2 10.7-17.3 27.9-15.1 44.4 16.2 1.3 32.6-8.2 42.6-20.3z" />
    </svg>
  );
}

type AuthErrorContext =
  | "signup"
  | "signin"
  | "access-code"
  | "recovery"
  | "reset"
  | "resend"
  | "verify";
type AuthFailureKind =
  | "existing-account"
  | "rate-limit"
  | "confirmation-delivery"
  | "email-delivery"
  | "signup-disabled"
  | "invalid-email"
  | "weak-password"
  | "redirect"
  | "generic";

function getAuthFailure(
  error: unknown,
  isEn: boolean,
  context: AuthErrorContext
): { kind: AuthFailureKind; message: string } {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code.toLowerCase() : "";
  const message = typeof record.message === "string" ? record.message.toLowerCase() : "";
  const status = typeof record.status === "number" ? record.status : 0;
  const signal = `${code} ${message}`;

  if (
    context === "signup" &&
    /(email_exists|user_already_exists|already registered|already exists)/.test(signal)
  ) {
    return {
      kind: "existing-account",
      message: isEn
        ? "This email already has an account. Sign in with your password, or recover access if you do not remember it."
        : "Este e-mail já tem uma conta. Entre com sua senha ou recupere o acesso se não lembrar.",
    };
  }

  if (
    status === 429 ||
    /(rate.?limit|too many requests|too many attempts|over_email_send_rate_limit)/.test(signal)
  ) {
    return {
      kind: "rate-limit",
      message: isEn
        ? "There were too many attempts. Wait a few minutes before trying again, then check your inbox and spam folder."
        : "Houve muitas tentativas. Aguarde alguns minutos antes de tentar de novo e confira também entrada e spam.",
    };
  }

  if (
    context === "signup" &&
    /(signup_disabled|email_provider_disabled|sign.?ups? (are )?disabled)/.test(signal)
  ) {
    return {
      kind: "signup-disabled",
      message: isEn
        ? "Email signup is temporarily unavailable. Please try again later."
        : "O cadastro por e-mail está temporariamente indisponível. Tente novamente mais tarde.",
    };
  }

  if (
    context === "signup" &&
    /(error sending.*(confirmation|email)|confirmation.*(send|deliver)|smtp|mailer)/.test(signal)
  ) {
    return {
      kind: "confirmation-delivery",
      message: isEn
        ? "We could not send the confirmation email right now. Wait a few minutes and try again; if the account was already created, use Recover access."
        : "Não conseguimos enviar o e-mail de confirmação agora. Aguarde alguns minutos e tente novamente; se a conta já tiver sido criada, use Recuperar acesso.",
    };
  }

  if (
    (context === "recovery" || context === "resend") &&
    /(could not send email|error sending.*email|not yet activated|smtp|gomail|mailer|unexpected_failure)/.test(signal)
  ) {
    return {
      kind: "email-delivery",
      message: isEn
        ? "The email service is temporarily unavailable. Try again later or contact support if you need access now."
        : "O serviço de e-mail está temporariamente indisponível. Tente novamente mais tarde ou fale com o suporte se precisar recuperar o acesso agora.",
    };
  }

  if (
    (context === "signup" || context === "reset") &&
    /(weak_password|password.*(weak|strength)|password should|password must)/.test(signal)
  ) {
    return {
      kind: "weak-password",
      message: isEn
        ? "Choose a stronger password with at least 8 characters."
        : "Escolha uma senha mais forte com pelo menos 8 caracteres.",
    };
  }

  if (
    context === "verify" &&
    /(invalid|expired|token|otp|verification|code)/.test(signal)
  ) {
    return {
      kind: "generic",
      message: isEn
        ? "That code is invalid or expired. Check the latest email and try again, or request a new code."
        : "Esse código é inválido ou expirou. Confira o e-mail mais recente ou peça um novo código.",
    };
  }

  if (/(email_address_invalid|invalid email|email.*valid|validation_failed)/.test(signal)) {
    return {
      kind: "invalid-email",
      message: isEn
        ? "Check the email address and try again."
        : "Confira o endereço de e-mail e tente novamente.",
    };
  }

  if (/(redirect|allow.?list|site.?url)/.test(signal)) {
    return {
      kind: "redirect",
      message: isEn
        ? "The account request reached the service, but its confirmation path needs attention. Try again later or contact support."
        : "A solicitação chegou ao serviço, mas o caminho de confirmação precisa de atenção. Tente novamente mais tarde ou fale com o suporte.",
    };
  }

  const messages: Record<AuthErrorContext, string> = {
    signup: isEn
      ? "We could not create the account right now. Check the fields and try again."
      : "Não conseguimos criar a conta agora. Confira os campos e tente novamente.",
    signin: isEn
      ? "Could not sign in. Check the email and password, or recover access."
      : "Não foi possível entrar. Revise e-mail e senha ou recupere o acesso.",
    "access-code": isEn
      ? "We could not send an access code right now. Check the email and try again."
      : "Não conseguimos enviar um código de acesso agora. Confira o e-mail e tente novamente.",
    recovery: isEn
      ? "Could not send the recovery email. Check the address and try again."
      : "Não foi possível enviar a recuperação. Revise o e-mail e tente novamente.",
    reset: isEn
      ? "Could not update the password. Open a fresh recovery link and try again."
      : "Não foi possível atualizar a senha. Abra um link de recuperação novo e tente outra vez.",
    resend: isEn
      ? "Could not resend the confirmation email. Check the address and try again."
      : "Não foi possível reenviar a confirmação. Revise o endereço e tente novamente.",
    verify: isEn
      ? "We could not confirm that code. Check the latest email and try again."
      : "Não foi possível confirmar esse código. Confira o e-mail mais recente e tente novamente.",
  };

  return { kind: "generic", message: messages[context] };
}

function getPasskeySignInFailure(error: unknown, isEn: boolean) {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const signal = `${record.code ?? ""} ${record.message ?? ""}`.toLowerCase();

  if (signal.includes("passkey_disabled")) {
    return isEn
      ? "Access keys are not enabled yet. Sign in with your password or an access code for now."
      : "As chaves de acesso ainda não estão habilitadas. Por enquanto, entre com sua senha ou código de acesso.";
  }

  if (/(not.?allowed|cancel|abort|ceremony_aborted)/.test(signal)) {
    return isEn
      ? "The device request was cancelled. You can use your password or try the access key again."
      : "A confirmação no dispositivo foi cancelada. Você pode usar sua senha ou tentar a chave de acesso novamente.";
  }

  if (/(not.?supported|webauthn|credential)/.test(signal)) {
    return isEn
      ? "This browser could not use an access key. Try an updated browser or sign in with your password."
      : "Este navegador não conseguiu usar uma chave de acesso. Tente um navegador atualizado ou entre com sua senha.";
  }

  return isEn
    ? "We could not sign in with an access key. Use your password or access code instead."
    : "Não foi possível entrar com uma chave de acesso. Use sua senha ou código de acesso.";
}

const productVisuals: Record<string, string> = {
  mensagem_do_dia: PDU_ASSETS.products.messageOfTheDay,
  carta_do_dia: PDU_ASSETS.products.cardOfTheDayDisplay,
  clareza_urgente: PDU_ASSETS.products.urgentClarity,
  caminho_3_cartas: PDU_ASSETS.products.threeCardPath,
  sinais_do_amor: PDU_ASSETS.products.loveSignalsDisplay,
  energia_da_semana: PDU_ASSETS.products.weekEnergyDisplay,
  mapa_do_momento: PDU_ASSETS.products.momentMapDisplay,
  circulo_do_universo: PDU_ASSETS.ambient.mandala,
};

function getProductFromNextParam(
  locale: string
): { productKey: string; title: string; price: string; visual: string } | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");
  if (!next) return null;

  // next looks like: /?product=clareza_urgente#produtos
  try {
    const destination = new URL(next, "https://palavras.local");
    const inner = destination.searchParams;
    const key = inner.get("product") ?? (destination.pathname === "/astrologia/mapa" ? "mapa_astral" : null);
    if (!key) return null;
    const productCurrency = resolveProductCurrency({
      currency: inner.get("currency") ?? params.get("currency"),
      locale,
    });

    if (key === "mapa_astral") {
      return {
        productKey: key,
        title: locale === "en" ? "Complete Birth Chart" : "Mapa Astral Completo",
        price: formatProductPrice(key, productCurrency),
        visual: PDU_ASSETS.astrology.myMap,
      };
    }

    const fromCards = productCards.find((p) => p.productKey === key);
    const cardPrice = fromCards ? getProductCardPrice(fromCards, productCurrency) : "";
    if (fromCards && cardPrice) {
      return {
        productKey: key,
        title: fromCards.title,
        price: cardPrice,
        visual: productVisuals[key] ?? PDU_ASSETS.surfaces.account,
      };
    }

    const fromPlans = pricingPlans.find((p) => p.productKey === key);
    if (fromPlans) {
      return {
        productKey: key,
        title: fromPlans.title,
        price: `${getPricingPlanPrice(fromPlans, productCurrency)}/${fromPlans.cadence}`,
        visual: productVisuals[key] ?? PDU_ASSETS.surfaces.account,
      };
    }
  } catch {
    // ignore parse errors
  }

  return null;
}

export default function EntrarPage() {
  const { locale } = useI18n();
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [state, setState] = useState<FormState>("idle");
  const [message, setMessage] = useState("");
  const [lastConfirmationEmail, setLastConfirmationEmail] = useState("");
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [existingAccountHint, setExistingAccountHint] = useState(false);
  const [resendState, setResendState] = useState<FormState>("idle");
  const [resendMessage, setResendMessage] = useState("");
  const [completedRedirect, setCompletedRedirect] = useState(DEFAULT_AUTH_REDIRECT);
  const [product, setProduct] = useState<{ productKey: string; title: string; price: string; visual: string } | null>(null);
  const [readingHistoryReason, setReadingHistoryReason] = useState(false);
  const passkeySupported = usePasskeySupport();
  const [passkeyState, setPasskeyState] = useState<FormState>("idle");
  const [passkeyMessage, setPasskeyMessage] = useState("");
  const [oauthProvider, setOauthProvider] = useState<OAuthProvider | null>(null);
  const isEn = locale === "en";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const reason = params.get("reason") === "reading-history";
      const mode = params.get("mode");
      const nextProduct = getProductFromNextParam(locale);
      setProduct(nextProduct);
      setReadingHistoryReason(reason);
      if (mode === "reset-password") setAuthMode("reset-password");
      else if (mode === "forgot") setAuthMode("forgot");
      else if (mode === "signup" || mode === "criar" || reason || nextProduct?.productKey === "mapa_astral") setAuthMode("signup");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [locale]);

  useEffect(() => {
    if (state !== "idle") return;

    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const error = params.get("error");
      const signedOut = params.get("signed_out") === "1";

      if (error === "link-invalido" || error === "missing-code") {
        setState("error");
        setMessage(
          locale === "en"
            ? "This confirmation or recovery link expired. Request a new one to continue."
            : "Este link de confirmação ou recuperação expirou. Peça um novo para continuar."
        );
        return;
      }

      if (signedOut) {
        setMessage(locale === "en" ? "You signed out safely." : "Você saiu da conta com segurança.");
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [locale, state]);

  function getNextPath() {
    const requested = new URLSearchParams(window.location.search).get("next");
    return sanitizeAuthRedirect(requested);
  }

  function continueAfterAuthentication(nextPath: string) {
    setCompletedRedirect(nextPath);
    window.location.assign(nextPath);
  }

  function switchMode(nextMode: AuthMode) {
    setAuthMode(nextMode);
    setState("idle");
    setMessage("");
    setOtpCode("");
    setLastConfirmationEmail("");
    setCanResendConfirmation(false);
    setExistingAccountHint(false);
    setResendState("idle");
    setResendMessage("");
    setPassword("");
    setConfirmPassword("");
    setPasskeyState("idle");
    setPasskeyMessage("");
    setOauthProvider(null);

    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  async function handlePasskeySignIn() {
    const supabase = getSupabaseBrowserClient();

    if (!supabase || !passkeySupported) {
      setPasskeyState("error");
      setPasskeyMessage(
        isEn
          ? "This browser is not ready to use an access key."
          : "Este navegador não está pronto para usar uma chave de acesso."
      );
      return;
    }

    setPasskeyState("sending");
    setPasskeyMessage("");

    try {
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error || !data.session) {
        setPasskeyState("error");
        setPasskeyMessage(getPasskeySignInFailure(error, isEn));
        return;
      }

      setPasskeyState("success");
      setPasskeyMessage(isEn ? "Signed in with your access key." : "Entrada confirmada com sua chave de acesso.");
      continueAfterAuthentication(getNextPath());
    } catch (error) {
      setPasskeyState("error");
      setPasskeyMessage(getPasskeySignInFailure(error, isEn));
    }
  }

  async function handleOAuthSignIn(provider: OAuthProvider) {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      setState("error");
      setMessage(
        isEn
          ? "Account connection is not configured yet."
          : "A conexão com a conta ainda não está configurada."
      );
      return;
    }

    setOauthProvider(provider);
    setState("idle");
    setMessage("");

    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: buildAuthCallbackUrl(window.location.origin, getNextPath()),
      },
    });

    if (!error) return;

    console.error("[auth] signInWithOAuth failed", {
      provider,
      message: error.message,
      code: error.code,
      status: error.status,
    });
    setOauthProvider(null);
    setState("error");
    setMessage(
      isEn
        ? `We could not start sign-in with ${provider === "google" ? "Google" : "Apple"}. Please try another option.`
        : `Não foi possível iniciar a entrada com ${provider === "google" ? "Google" : "Apple"}. Use outra opção ou tente novamente.`
    );
  }

  function validatePasswordPair() {
    if (password.length < PASSWORD_MIN_LENGTH) {
      setState("error");
      setMessage(
        locale === "en"
          ? `Use at least ${PASSWORD_MIN_LENGTH} characters.`
          : `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
      );
      return false;
    }
    if ((authMode === "signup" || authMode === "reset-password") && password !== confirmPassword) {
      setState("error");
      setMessage(
        locale === "en"
          ? "The passwords do not match."
          : "As senhas não conferem."
      );
      return false;
    }
    return true;
  }

  function validateOtpCode() {
    if (!/^\d{6,8}$/.test(otpCode)) {
      setState("error");
      setMessage(
        locale === "en"
          ? "Enter the complete verification code from the latest email."
          : "Digite o código completo de verificação do e-mail mais recente."
      );
      return false;
    }
    return true;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      setState("error");
      setMessage(
        locale === "en"
          ? "Account connection is not configured yet."
          : "A conexão com a conta ainda não está configurada."
      );
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (authMode !== "reset-password" && !cleanEmail.includes("@")) {
      setState("error");
      setMessage(isEn ? "Enter a valid email." : "Informe um e-mail válido.");
      return;
    }

    setState("sending");
    setMessage("");
    const isOtpVerification =
      authMode === "verify-email" ||
      authMode === "verify-access-code" ||
      authMode === "verify-recovery";
    setCanResendConfirmation(isOtpVerification);
    setExistingAccountHint(false);
    setResendState("idle");
    setResendMessage("");

    const nextPath = getNextPath();

    if (authMode === "forgot") {
      const recoveryNext = `/entrar?mode=reset-password&next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: buildAuthCallbackUrl(window.location.origin, recoveryNext),
      });

      if (error) {
        console.error("[auth] resetPasswordForEmail failed", {
          message: error.message,
          code: error.code,
          status: error.status,
        });
        setState("error");
        setMessage(getAuthFailure(error, isEn, "recovery").message);
        return;
      }

      setAuthMode("verify-recovery");
      setEmail(cleanEmail);
      setOtpCode("");
      setLastConfirmationEmail(cleanEmail);
      setCanResendConfirmation(true);
      setState("sent");
      setMessage(
        locale === "en"
          ? "We sent a recovery code. Enter it here to choose a new password."
          : "Enviamos um código de recuperação. Digite-o aqui para escolher uma nova senha."
      );
      return;
    }

    if (authMode === "access-code") {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          // A code is only an entry method for an existing account.
          shouldCreateUser: false,
        },
      });

      if (error) {
        console.error("[auth] signInWithOtp failed", {
          message: error.message,
          code: error.code,
          status: error.status,
        });
        setState("error");
        setMessage(getAuthFailure(error, isEn, "access-code").message);
        return;
      }

      setAuthMode("verify-access-code");
      setEmail(cleanEmail);
      setOtpCode("");
      setLastConfirmationEmail(cleanEmail);
      setCanResendConfirmation(true);
      setState("sent");
      setMessage(
        isEn
          ? "We sent an access code. Enter it here to open your Universe."
          : "Enviamos um código de acesso. Digite-o aqui para abrir seu Universo."
      );
      return;
    }

    if (isOtpVerification) {
      if (!validateOtpCode()) return;

      const verificationType =
        authMode === "verify-recovery" ? "recovery" : "email";
      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: otpCode,
        type: verificationType,
      });

      if (error) {
        console.error("[auth] verifyOtp failed", {
          message: error.message,
          code: error.code,
          status: error.status,
          type: verificationType,
        });
        setState("error");
        setCanResendConfirmation(true);
        setMessage(getAuthFailure(error, isEn, "verify").message);
        return;
      }

      setOtpCode("");
      setCanResendConfirmation(false);

      if (authMode === "verify-recovery") {
        setAuthMode("reset-password");
        setState("idle");
        setMessage(
          locale === "en"
            ? "Email confirmed. Choose your new password below."
            : "E-mail confirmado. Escolha sua nova senha abaixo."
        );
        return;
      }

      if (authMode === "verify-access-code" && !data.session) {
        setState("error");
        setCanResendConfirmation(true);
        setMessage(
          isEn
            ? "The code was confirmed, but the session could not be opened. Request a new code and try again."
            : "O código foi confirmado, mas não foi possível abrir a sessão. Peça outro código e tente novamente."
        );
        return;
      }

      if (!data.session) {
        setAuthMode("login");
        setState("success");
        setMessage(
          locale === "en"
            ? "Email confirmed. Sign in with the password you created."
            : "E-mail confirmado. Entre com a senha que você criou."
        );
        return;
      }

      setState("success");
      setMessage(locale === "en" ? "Email confirmed." : "E-mail confirmado.");
      continueAfterAuthentication(nextPath);
      return;
    }

    if (!validatePasswordPair()) return;

    if (authMode === "reset-password") {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        console.error("[auth] updateUser password failed", {
          message: error.message,
          code: error.code,
          status: error.status,
        });
        setState("error");
        setMessage(getAuthFailure(error, isEn, "reset").message);
        return;
      }

      setState("success");
      setMessage(locale === "en" ? "Password updated." : "Senha atualizada.");
      continueAfterAuthentication(nextPath);
      return;
    }

    if (authMode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: buildAuthCallbackUrl(window.location.origin, nextPath),
        },
      });

      if (error) {
        const failure = getAuthFailure(error, isEn, "signup");
        console.error("[auth] signUp failed", {
          message: error.message,
          code: error.code,
          status: error.status,
        });
        if (failure.kind === "existing-account") {
          setState("sent");
          setExistingAccountHint(true);
          setCanResendConfirmation(false);
          setLastConfirmationEmail(cleanEmail);
        } else {
          setState("error");
        }
        setMessage(failure.message);
        return;
      }

      if (data.session) {
        setState("success");
        setMessage(locale === "en" ? "Account created." : "Conta criada.");
        continueAfterAuthentication(nextPath);
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setState("sent");
        setExistingAccountHint(true);
        setCanResendConfirmation(false);
        setLastConfirmationEmail(cleanEmail);
        setMessage(
          locale === "en"
            ? "This email may already have an account. Use your password to sign in, or recover access if you do not remember it."
            : "Este e-mail pode já ter uma conta. Entre com sua senha ou recupere o acesso se não lembrar."
        );
        return;
      }

      setState("sent");
      setAuthMode("verify-email");
      setLastConfirmationEmail(cleanEmail);
      setOtpCode("");
      setCanResendConfirmation(true);
      setMessage(
        readingHistoryReason
          ? locale === "en"
            ? "We sent a confirmation code. Enter it here to protect the reading saved on this device; after that, use your password on this page."
            : "Enviamos um código de confirmação. Digite-o aqui para proteger a tirada salva neste dispositivo; depois disso, use sua senha nesta página."
          : locale === "en"
            ? "We sent a confirmation code. Enter it here once; after that, you can sign in with your password."
            : "Enviamos um código de confirmação. Digite-o aqui uma vez; depois disso, você entra com sua senha."
      );
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      const failure = getAuthFailure(error, isEn, "signin");
      console.error("[auth] signInWithPassword failed", {
        message: error.message,
        code: error.code,
        status: error.status,
      });
      setState("error");
      if (error.message.toLowerCase().includes("email not confirmed")) {
        setState("sent");
        setAuthMode("verify-email");
        setLastConfirmationEmail(cleanEmail);
        setOtpCode("");
        setCanResendConfirmation(true);
        setMessage(
          locale === "en"
            ? "This account still needs email confirmation. Resend the code, enter it here, and then sign in with your password."
            : "Esta conta ainda precisa de confirmação por e-mail. Reenvie o código, digite-o aqui e depois entre com sua senha."
        );
      } else {
        setMessage(failure.message);
      }
      return;
    }

    setState("success");
    setMessage(locale === "en" ? "Signed in." : "Entrada confirmada.");
    continueAfterAuthentication(nextPath);
  }

  async function handleResendConfirmation() {
    const supabase = getSupabaseBrowserClient();
    const cleanEmail = (lastConfirmationEmail || email).trim().toLowerCase();

    if (!supabase || !cleanEmail.includes("@")) {
      setResendState("error");
      setResendMessage(
        isEn
          ? "Enter the account email again before resending."
          : "Informe novamente o e-mail da conta antes de reenviar."
      );
      return;
    }

    setResendState("sending");
    setResendMessage("");

    const isRecovery = authMode === "verify-recovery";
    const isAccessCode = authMode === "verify-access-code";
    const { error } = isRecovery
      ? await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: buildAuthCallbackUrl(
            window.location.origin,
            `/entrar?mode=reset-password&next=${encodeURIComponent(getNextPath())}`
          ),
        })
      : isAccessCode
        ? await supabase.auth.signInWithOtp({
            email: cleanEmail,
            options: {
              shouldCreateUser: false,
            },
          })
        : await supabase.auth.resend({
            type: "signup",
            email: cleanEmail,
            options: {
              emailRedirectTo: buildAuthCallbackUrl(window.location.origin, getNextPath()),
            },
          });

    if (error) {
      const failure = getAuthFailure(error, isEn, isAccessCode ? "access-code" : "resend");
      console.error("[auth] resend authentication email failed", {
        message: error.message,
        code: error.code,
        status: error.status,
      });
      setResendState("error");
      setResendMessage(failure.message);
      return;
    }

    setLastConfirmationEmail(cleanEmail);
    setEmail(cleanEmail);
    setOtpCode("");
    setCanResendConfirmation(true);
    setExistingAccountHint(false);
    setAuthMode(
      isRecovery ? "verify-recovery" : isAccessCode ? "verify-access-code" : "verify-email"
    );
    setResendState("sent");
    setResendMessage(
      isEn
        ? `${isRecovery ? "Recovery code" : isAccessCode ? "Access code" : "Confirmation code"} resent. Check inbox, spam, and promotions.`
        : `${isRecovery ? "Código de recuperação" : isAccessCode ? "Código de acesso" : "Código de confirmação"} reenviado. Confira entrada, spam e promoções.`
    );
  }

  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "suporte@palavrasdouniverso.com";
  const isSubmitting = state === "sending";
  const isResending = resendState === "sending";
  const isOtpMode =
    authMode === "verify-email" ||
    authMode === "verify-access-code" ||
    authMode === "verify-recovery";
  const isAccessCodeRequest = authMode === "access-code";
  const isAccessCodeVerification = authMode === "verify-access-code";
  const needsEmail = authMode !== "reset-password";
  const needsPassword = authMode !== "forgot" && !isOtpMode && !isAccessCodeRequest;
  const needsConfirmPassword = authMode === "signup" || authMode === "reset-password";
  const modeTitle =
    authMode === "signup"
      ? isEn ? "Create your account." : "Crie sua conta."
      : authMode === "access-code"
        ? isEn ? "Access with a code." : "Acesse com um código."
      : authMode === "forgot"
        ? isEn ? "Recover access." : "Recupere o acesso."
        : authMode === "verify-email"
          ? isEn ? "Confirm your email." : "Confirme seu e-mail."
          : authMode === "verify-access-code"
            ? isEn ? "Confirm your access." : "Confirme seu acesso."
          : authMode === "verify-recovery"
            ? isEn ? "Confirm recovery." : "Confirme a recuperação."
        : authMode === "reset-password"
          ? isEn ? "Define a new password." : "Defina uma nova senha."
          : isEn ? "Enter your Universe." : "Entre no seu Universo.";
  const modeBody =
    authMode === "signup"
      ? isEn
        ? "Confirm your email once. After that, your password keeps the path open on this page."
        : "Confirme seu e-mail uma vez. Depois disso, sua senha mantém o caminho aberto nesta página."
      : authMode === "access-code"
        ? isEn
          ? "Use the email for your existing account. We will send a one-time code, not a tracked link."
          : "Use o e-mail da sua conta existente. Enviaremos um código único, não um link rastreável."
      : authMode === "forgot"
        ? isEn
          ? "Enter your email and we will send a recovery code."
          : "Informe seu e-mail e enviaremos um código de recuperação."
        : authMode === "verify-email"
          ? isEn
            ? "Enter the code from the latest email to confirm your account."
            : "Digite o código do e-mail mais recente para confirmar sua conta."
        : authMode === "verify-access-code"
          ? isEn
            ? "Enter the code from the latest email to enter your account."
            : "Digite o código do e-mail mais recente para entrar na sua conta."
        : authMode === "verify-recovery"
          ? isEn
            ? "Enter the code from the latest email to continue recovering access."
            : "Digite o código do e-mail mais recente para continuar recuperando o acesso."
        : authMode === "reset-password"
          ? isEn
            ? "Choose the password you want to use from now on."
            : "Escolha a senha que você quer usar daqui em diante."
        : locale === "en"
          ? "Use your email and password to return without waiting for a new link."
          : "Use seu e-mail e senha para voltar sem esperar por um novo link.";
  const submitLabel =
    authMode === "signup"
      ? isEn ? "Create account" : "Criar conta"
      : authMode === "access-code"
        ? isEn ? "Send access code" : "Enviar código de acesso"
      : authMode === "forgot"
        ? isEn ? "Send recovery code" : "Enviar código"
        : isOtpMode
          ? isEn ? "Confirm code" : "Confirmar código"
        : authMode === "reset-password"
          ? isEn ? "Save new password" : "Salvar nova senha"
          : isEn ? "Sign in" : "Entrar";

  return (
    <ExistingSessionGate>
    <main className="pdu-auth-page ritual-texture min-h-screen px-4 py-12 text-[#241b18]">
      <section className="mx-auto w-full max-w-md rounded-lg border border-[#dfccb0] bg-[#fffaf2] p-6 shadow-[0_24px_70px_rgba(66,48,31,0.16)] sm:p-8">
        <Link
          href={product?.productKey === "mapa_astral" ? "/astrologia" : "/"}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#6f615a]"
        >
          <ArrowLeft size={16} />
          {isEn ? "Back" : "Voltar"}
        </Link>

        <div className={product ? "mt-8 grid h-12 w-12 place-items-center rounded-lg border border-[#dfccb0] bg-white/70" : "mt-8 h-36 w-36 sm:h-40 sm:w-40"}>
          <Image
            src={product?.visual ?? PDU_ASSETS.surfaces.account}
            alt={isEn ? "Palavras do Universo account" : "Conta Palavras do Universo"}
            width={product ? 36 : 160}
            height={product ? 36 : 160}
            priority
            className={product ? "h-9 w-9 object-contain" : "h-full w-full object-contain"}
          />
        </div>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-[#8a6b3f]">
          {isEn ? "Your account" : "Sua conta"}
        </p>
        <h1 className="brand-serif mt-2 text-4xl font-semibold leading-none">
          {modeTitle}
        </h1>

        {readingHistoryReason ? (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-[#a9cdbf] bg-[#eef8f2] px-4 py-3">
            <Image
              src={PDU_ASSETS.surfaces.saved}
              alt=""
              width={22}
              height={22}
              className="mt-0.5 h-5 w-5 shrink-0 object-contain"
            />
            <p className="text-sm leading-6 text-[#315d56]">
              {isEn
                ? "Create your free account to protect the reading already saved on this device. After confirming once, you return here with your password."
                : "Crie sua conta grátis para proteger a tirada que já está salva neste dispositivo. Depois de confirmar uma vez, você volta aqui com sua senha."}
            </p>
          </div>
        ) : product ? (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-[#d4b896] bg-[#fdf3e3] px-4 py-3">
            <Image
              src={product.visual}
              alt=""
              width={28}
              height={28}
              className="mt-0.5 h-6 w-6 shrink-0 rounded object-cover"
            />
            <p className="text-sm leading-6 text-[#4d3c31]">
              {product.productKey === "mapa_astral" ? (
                isEn ? (
                  <>Create your free account to open your first personalized layer. After seeing it, you decide whether to unlock the complete map.</>
                ) : (
                  <>Crie sua conta grátis para abrir sua primeira camada personalizada. Depois de ver o mapa, você decide se quer liberar a versão completa.</>
                )
              ) : isEn ? (
                <>
                  To open the free first layer and then choose whether to unlock <strong>{product.title}</strong> ({product.price}, one-time payment), sign in or create your free account.
                </>
              ) : (
                <>
                  Para abrir a primeira camada gratuita e depois escolher se quer liberar <strong>{product.title}</strong> ({product.price}, pagamento único), entre ou crie sua conta grátis.
                </>
              )}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-sm leading-6 text-[#6f615a]">
            {modeBody}
          </p>
        )}

        {authMode === "login" || authMode === "signup" ? (
          <div className="mt-7 grid grid-cols-2 rounded-lg border border-[#d8c3a6] bg-white/60 p-1">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${
                authMode === "login"
                  ? "bg-[#241b18] text-[#fff7e8]"
                  : "text-[#6f615a] hover:bg-white"
              }`}
            >
              <KeyRound size={15} />
              {isEn ? "Sign in" : "Entrar"}
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${
                authMode === "signup"
                  ? "bg-[#241b18] text-[#fff7e8]"
                  : "text-[#6f615a] hover:bg-white"
              }`}
            >
              <UserPlus size={15} />
              {isEn ? "Create" : "Criar"}
            </button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className={authMode === "login" || authMode === "signup" ? "mt-5" : "mt-7"}>
          {needsEmail ? (
            <>
              <label htmlFor="email" className="text-sm font-semibold text-[#4d3c31]">
                {isEn ? "Your email" : "Seu e-mail"}
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#d8c3a6] bg-white px-3">
                <Mail size={17} className="text-[#8a786b]" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={isEn ? "you@example.com" : "voce@exemplo.com"}
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
                />
              </div>
            </>
          ) : null}

          {isOtpMode ? (
            <>
              <label htmlFor="otp-code" className="mt-4 block text-sm font-semibold text-[#4d3c31]">
                {isEn ? "Verification code" : "Código de verificação"}
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#d8c3a6] bg-white px-3">
                <KeyRound size={17} className="text-[#8a786b]" />
                <input
                  id="otp-code"
                  name="otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoCapitalize="off"
                  spellCheck={false}
                  required
                  maxLength={8}
                  value={otpCode}
                  onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 8))}
                  placeholder={isEn ? "Enter the code" : "Digite o código"}
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm tracking-[0.18em] outline-none"
                />
              </div>
            </>
          ) : null}

          {needsPassword ? (
            <>
              <label htmlFor="password" className="mt-4 block text-sm font-semibold text-[#4d3c31]">
                {authMode === "reset-password"
                  ? isEn ? "New password" : "Nova senha"
                  : isEn ? "Password" : "Senha"}
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#d8c3a6] bg-white px-3">
                <Lock size={17} className="text-[#8a786b]" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={authMode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={isEn ? "At least 8 characters" : "Pelo menos 8 caracteres"}
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
                />
              </div>
            </>
          ) : null}

          {needsConfirmPassword ? (
            <>
              <label htmlFor="confirm-password" className="mt-4 block text-sm font-semibold text-[#4d3c31]">
                {isEn ? "Confirm password" : "Confirmar senha"}
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#d8c3a6] bg-white px-3">
                <Lock size={17} className="text-[#8a786b]" />
                <input
                  id="confirm-password"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={isEn ? "Repeat your password" : "Repita sua senha"}
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
                />
              </div>
            </>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#241b18] px-4 py-3 text-sm font-semibold text-[#fff7e8] hover:bg-[#3a2c25] disabled:cursor-default disabled:opacity-70"
          >
            {isSubmitting ? <Loader2 size={17} className="animate-spin" /> : null}
            {submitLabel}
          </button>
        </form>

        {authMode === "login" || authMode === "signup" ? (
          <div className="mt-4">
            <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.14em] text-[#8a786b]">
              <span className="h-px flex-1 bg-[#e6d7c2]" aria-hidden />
              {isEn ? "or continue with" : "ou continue com"}
              <span className="h-px flex-1 bg-[#e6d7c2]" aria-hidden />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleOAuthSignIn("google")}
                disabled={oauthProvider !== null}
                className="group relative inline-flex min-h-14 items-center justify-center gap-3 overflow-hidden rounded-2xl border border-[#c6a86b]/55 bg-[linear-gradient(135deg,#fffdf8_0%,#f7eedf_100%)] px-4 py-3 text-sm font-semibold text-[#35231f] shadow-[0_8px_18px_rgba(75,48,34,0.06)] transition hover:-translate-y-0.5 hover:border-[#9d7540] hover:shadow-[0_12px_24px_rgba(75,48,34,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a6b3f] active:translate-y-0 disabled:cursor-wait disabled:opacity-70"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#e6d2a6] bg-[linear-gradient(145deg,#281d35,#503568)] text-[#f8dda0] shadow-[0_3px_9px_rgba(43,30,53,0.2)]">
                  {oauthProvider === "google" ? <Loader2 size={17} className="animate-spin" aria-label={isEn ? "Loading" : "Carregando"} /> : <GoogleMark />}
                </span>
                <span>{isEn ? "Continue with Google" : "Continuar com Google"}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOAuthSignIn("apple")}
                disabled
                aria-describedby="apple-login-status"
                className="relative inline-flex min-h-14 items-center justify-center gap-3 overflow-hidden rounded-2xl border border-[#c6a86b]/35 bg-[linear-gradient(135deg,#f6efe4_0%,#eee4d5_100%)] px-4 py-3 text-sm font-semibold text-[#65564c] shadow-[0_6px_14px_rgba(75,48,34,0.04)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a6b3f] disabled:cursor-not-allowed disabled:opacity-75"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#b99a60]/55 bg-[linear-gradient(145deg,#281d35,#503568)] text-[#fffaf2] shadow-[0_3px_9px_rgba(43,30,53,0.18)]">
                  <AppleMark />
                </span>
                <span className="flex flex-col items-start gap-0.5 text-left">
                  <span>{isEn ? "Continue with Apple" : "Continuar com Apple"}</span>
                  <span id="apple-login-status" className="text-[0.65rem] font-medium tracking-wide text-[#8a6b3f]">{isEn ? "Coming soon" : "Em breve"}</span>
                </span>
              </button>
            </div>
          </div>
        ) : null}

        {authMode === "login" ? (
          <>
            {passkeySupported ? (
              <div className="mt-4 rounded-lg border border-[#dfccb0] bg-[#fffaf2] p-3">
                <p className="text-sm leading-6 text-[#6f615a]">
                  {isEn
                    ? "Prefer Face ID, Touch ID, your device PIN, or a security key?"
                    : "Prefere usar Face ID, Touch ID, PIN do dispositivo ou chave de segurança?"}
                </p>
                <button
                  type="button"
                  onClick={handlePasskeySignIn}
                  disabled={passkeyState === "sending"}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#8a6b3f] bg-white px-4 py-3 text-sm font-semibold text-[#5f462f] hover:bg-[#f6ead6] disabled:cursor-default disabled:opacity-70"
                >
                  {passkeyState === "sending" ? <Loader2 size={17} className="animate-spin" /> : <KeyRound size={17} />}
                  {passkeyState === "sending"
                    ? isEn ? "Waiting for your device..." : "Aguardando seu dispositivo..."
                    : isEn ? "Sign in with an access key" : "Entrar com chave de acesso"}
                </button>
                {passkeyMessage ? (
                  <p
                    role={passkeyState === "error" ? "alert" : "status"}
                    className={`mt-3 rounded-lg border p-3 text-sm leading-6 ${
                      passkeyState === "error"
                        ? "border-[#d9aaa8] bg-[#fff1f0] text-[#7b3330]"
                        : "border-[#a9cdbf] bg-[#eef8f2] text-[#315d56]"
                    }`}
                  >
                    {passkeyMessage}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => switchMode("access-code")}
                className="text-sm font-semibold text-[#5f462f] underline-offset-4 hover:underline"
              >
                {isEn ? "Use an access code" : "Usar código de acesso"}
              </button>
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="text-sm font-semibold text-[#5f462f] underline-offset-4 hover:underline"
              >
                {isEn ? "Forgot your password?" : "Esqueceu sua senha?"}
              </button>
            </div>
          </>
        ) : authMode === "access-code" || authMode === "forgot" || authMode === "verify-email" || authMode === "verify-access-code" || authMode === "verify-recovery" || authMode === "reset-password" ? (
          <button
            type="button"
            onClick={() => switchMode("login")}
            className="mt-3 text-sm font-semibold text-[#5f462f] underline-offset-4 hover:underline"
          >
            {isEn ? "Back to sign in" : "Voltar para entrar"}
          </button>
        ) : null}

        {message ? (
          <p
            className={`mt-4 rounded-lg border p-3 text-sm leading-6 ${
              state === "error"
                ? "border-[#d9aaa8] bg-[#fff1f0] text-[#7b3330]"
                : "border-[#a9cdbf] bg-[#eef8f2] text-[#315d56]"
            }`}
          >
            {message}
          </p>
        ) : null}

        {state === "success" ? (
          <a
            href={completedRedirect}
            className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-[#8a6b3f] bg-white px-4 py-3 text-sm font-semibold text-[#5f462f] transition hover:bg-[#f6ead6]"
          >
            {isEn ? "Continue to my Universe" : "Continuar para o meu Universo"}
          </a>
        ) : null}

        {state === "sent" && existingAccountHint ? (
          <div className="mt-4 rounded-lg border border-[#d8c3a6] bg-[#fffaf2] p-4">
            <p className="text-sm leading-6 text-[#6f615a]">
              {isEn
                ? "For an existing account, no new confirmation email is sent. Sign in with the password you created or recover access now."
                : "Para uma conta já existente, nenhum novo e-mail de confirmação é enviado. Entre com a senha criada ou recupere o acesso agora."}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#241b18] px-4 py-2.5 text-sm font-semibold text-[#fff7e8] hover:bg-[#3a2c25]"
              >
                <KeyRound size={16} />
                {isEn ? "Sign in" : "Entrar com senha"}
              </button>
              <button
                type="button"
                onClick={() => switchMode("access-code")}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#8a6b3f] px-4 py-2.5 text-sm font-semibold text-[#5f462f] hover:bg-[#f6ead6]"
              >
                <KeyRound size={16} />
                {isEn ? "Use access code" : "Usar código"}
              </button>
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#8a6b3f] px-4 py-2.5 text-sm font-semibold text-[#5f462f] hover:bg-[#f6ead6]"
              >
                <Mail size={16} />
                {isEn ? "Recover access" : "Recuperar acesso"}
              </button>
            </div>
          </div>
        ) : null}

        {(state === "sent" || (isOtpMode && state === "error")) && canResendConfirmation ? (
          <div className="mt-4 rounded-lg border border-[#dfccb0] bg-white/70 p-4">
            <p className="text-sm leading-6 text-[#6f615a]">
              {isOtpMode
                ? isEn
                  ? isAccessCodeVerification
                    ? "Use the latest access code. If needed, request another one and check spam and promotions."
                    : "Use the latest code. If needed, request another one and check spam and promotions."
                  : isAccessCodeVerification
                    ? "Use o código de acesso mais recente. Se necessário, peça outro e confira também spam e promoções."
                    : "Use o código mais recente. Se necessário, peça outro e confira também spam e promoções."
                : isEn
                  ? "If it does not arrive in a minute, resend the confirmation. Also check spam and promotions."
                  : "Se não chegar em um minuto, reenvie a confirmação. Confira também spam e promoções."}
            </p>
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={isResending}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#8a6b3f] px-4 py-2.5 text-sm font-semibold text-[#5f462f] hover:bg-[#f6ead6] disabled:cursor-default disabled:opacity-70"
            >
              {isResending ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
              {isOtpMode
                ? isEn
                  ? isAccessCodeVerification
                    ? "Resend access code"
                    : "Resend code"
                  : isAccessCodeVerification
                    ? "Reenviar código de acesso"
                    : "Reenviar código"
                : isEn
                  ? "Resend confirmation"
                  : "Reenviar confirmação"}
            </button>
            {resendMessage ? (
              <p
                className={`mt-3 text-sm leading-6 ${
                  resendState === "error" ? "text-[#7b3330]" : "text-[#315d56]"
                }`}
              >
                {resendMessage}
              </p>
            ) : null}
          </div>
        ) : null}

        <p className="mt-6 text-xs leading-5 text-[#8a786b]">
          {isEn
            ? "Your password stays with you. Confirmation and recovery codes are used only when needed."
            : "Sua senha fica com você. Códigos de confirmação e recuperação só são usados quando necessário."}
          {" "}
          {isEn ? "Need help?" : "Precisa de ajuda?"}{" "}
          <a className="font-semibold text-[#5f462f] underline-offset-4 hover:underline" href={`mailto:${supportEmail}`}>
            {supportEmail}
          </a>
        </p>
      </section>
      <PduAssetStory {...PDU_ASSET_STORIES.auth} tone="light" />
    </main>
    </ExistingSessionGate>
  );
}
