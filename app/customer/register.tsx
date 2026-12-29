// app/customer/register.tsx

import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../data/supabaseClient";

/**
 * Customer registration using the same Fina/Freight UI pattern.
 *
 * Customers register for free and review the platform agreement.
 */

const COLORS = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  surface: "#F8FAFC",
  surface2: "#F1F5F9",
  primary: "#635BFF",
  primaryDark: "#4638D8",
  primarySoft: "#EEF2FF",
  accent: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
  text: "#101828",
  muted: "#667085",
  border: "#E5E7EB",
  dark: "#111827",
  white: "#FFFFFF",
  navy: "#020617",
};

const SECURITY_QUESTIONS = [
  "What was the name of your first pet?",
  "What city were you born in?",
  "What is your motherâ€™s maiden name?",
  "What was the name of your elementary school?",
  "What was your first car?",
  "What is your favorite food?",
  "What was the name of your childhood best friend?",
  "What street did you grow up on?",
  "What is your favorite teacherâ€™s name?",
  "What is your favorite color?",
];

const STEPS = [
  { key: "account", title: "Account", icon: "person-outline" },
  { key: "delivery", title: "Delivery", icon: "location-outline" },
  { key: "security", title: "Security", icon: "key-outline" },
  { key: "save", title: "Save profile", icon: "save-outline" },
  { key: "legal", title: "Legal", icon: "document-text-outline" },
  { key: "review", title: "Review", icon: "checkmark-done-outline" },
] as const;

type CustomerRecord = {
  id: string;
  customer_id?: string;
  auth_user_id?: string;
  profile_id?: string;
  account_id?: string | null;
  role: "customer";

  full_name: string;
  name: string;
  email: string;
  phone: string;
  username: string;

  delivery_address?: string | null;
  delivery_city?: string | null;
  delivery_state?: string | null;
  delivery_zip?: string | null;
  delivery_instructions?: string | null;
  preferred_delivery_option?: string | null;

  account_active: boolean;
  application_complete: boolean;
  application_submitted: boolean;
  submitted_at?: string | null;


  security_question_1?: string;
  security_answer_1?: string | null;
  security_question_2?: string;
  security_answer_2?: string | null;
  security_question_3?: string;
  security_answer_3?: string | null;

  notifications_enabled?: boolean;
  expo_push_token?: string;

  created_at?: string;
  updated_at?: string;
};

function showNotice(title: string, message: string, buttons?: Parameters<typeof Alert.alert>[2]) {
  if (Platform.OS === "web" && !buttons) window.alert(message);
  else Alert.alert(title, message, buttons);
}

function clean(value: any) {
  return String(value ?? "").trim();
}

function normalize(value: any) {
  return clean(value).toLowerCase();
}

function normalizeAnswer(value: any) {
  return normalize(value);
}

function fallbackCustomerAccountId() {
  const stamp = Date.now().toString().slice(-6);
  return `Customer_${stamp}`;
}

function buildCustomerSession(row: any) {
  const id = clean(row?.id || row?.customer_id || row?.customerId);
  const accountId = clean(row?.account_id || row?.accountId);

  const active = Boolean(id) && row?.account_active !== false && row?.accountActive !== false;

  return {
    ...row,
    id,
    customerId: id,
    customer_id: id,
    authUserId: clean(row?.auth_user_id || row?.authUserId || id),
    auth_user_id: clean(row?.auth_user_id || row?.authUserId || id),
    profileId: clean(row?.profile_id || row?.profileId || id),
    profile_id: clean(row?.profile_id || row?.profileId || id),
    role: "customer",

    accountId,
    account_id: accountId,

    fullName: clean(row?.full_name || row?.fullName || row?.name),
    full_name: clean(row?.full_name || row?.fullName || row?.name),
    name: clean(row?.name || row?.full_name || row?.fullName),
    email: normalize(row?.email || row?.customer_email),
    phone: clean(row?.phone),
    username: normalize(row?.username),

    delivery_address: clean(row?.delivery_address),
    delivery_city: clean(row?.delivery_city),
    delivery_state: clean(row?.delivery_state),
    delivery_zip: clean(row?.delivery_zip),
    delivery_instructions: clean(row?.delivery_instructions),
    preferred_delivery_option: clean(row?.preferred_delivery_option || "delivery"),

    accountActive: active,
    account_active: active,

    applicationComplete: active,
    application_complete: active,

    applicationSubmitted: active,
    application_submitted: active,

    updatedAt: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}


async function saveCurrentCustomer(customerAccount: any) {
  const session = buildCustomerSession(customerAccount);

  await AsyncStorage.multiSet([
    ["pendingCustomer", JSON.stringify(session)],
    ["currentCustomer", JSON.stringify(session)],
    ["currentUser", JSON.stringify(session)],
    ["farm2homeCurrentCustomer", JSON.stringify(session)],
    ["userRole", "customer"],
    ["currentUserRole", "customer"],
    ["lastLoginRole", "customer"],
    ["lastCustomerDashboardReady", session.account_active ? "true" : "false"],
  ]);
}


const LEGAL_AGREEMENT_TYPE = "platform_agreement";
const LEGAL_AGREEMENT_VERSION = "1.0";

const PLATFORM_AGREEMENT_TEXT = `
FARM2HOME DIRECT PLATFORM AGREEMENT
VERSION 1.0

Effective Date: September 9, 2026

1. PLATFORM PURPOSE
Farm2Home Direct is a technology marketplace designed to connect customers with independent farmers, producers, freight carriers, and drivers. Farm2Home Direct provides technology for marketplace listings, communications, orders, payments, pickup, delivery, freight coordination, tracking, subscriptions, and related services.

2. INDEPENDENT USERS
Farmers, producers, sellers, freight carriers, and drivers using Farm2Home Direct are independent businesses or service providers. They are not employees, agents, representatives, partners, or joint venturers of Farm2Home Direct merely because they use the platform.

3. FARMER AND SELLER RESPONSIBILITY
Independent farmers, producers, and sellers are responsible for the products they list or sell, including quality, safety, legality, freshness, descriptions, pricing, availability, packaging, labeling, allergen information, storage, handling, permits, licenses, taxes, and compliance with applicable law.

4. CUSTOMER RESPONSIBILITY
Customers are responsible for reviewing product descriptions, seller information, ingredients, allergens, pickup or delivery terms, storage requirements, and other relevant information before purchasing, receiving, storing, preparing, or consuming products.

5. FREIGHT AND DRIVER RESPONSIBILITY
Independent freight carriers and drivers are responsible for their transportation and delivery activities, including licensing, registrations, operating authority where applicable, insurance, vehicle condition, safety, handling, custody, security, pickup, transportation, and delivery.

6. FARM2HOME DIRECT'S ROLE
Farm2Home Direct provides technology that facilitates connections and transactions between platform participants. Except where expressly stated otherwise for a specific service, Farm2Home Direct does not itself grow, manufacture, produce, harvest, inspect, package, prepare, transport, deliver, or independently verify products or services offered by independent users.

7. USER CONDUCT
Each user is responsible for the accuracy and legality of information, listings, messages, documents, images, business information, and other content submitted to Farm2Home Direct.

8. THIRD-PARTY SERVICES
Farm2Home Direct may use third-party providers for authentication, payments, payouts, hosting, communications, notifications, mapping, location, and other platform functions. Third-party services may also be subject to the applicable provider's terms and policies.

9. NO GUARANTEE OF INDEPENDENT USER PERFORMANCE
Farm2Home Direct cannot guarantee that an independent user will complete a transaction, fulfill an order, deliver a product, perform transportation services, or otherwise perform exactly as another user expects.

10. LIMITATION OF PLATFORM RESPONSIBILITY
To the fullest extent permitted by applicable law, Farm2Home Direct is not responsible for the independent acts, omissions, representations, products, services, transportation activities, delivery performance, business practices, or conduct of users of the platform. Nothing in this agreement excludes or limits responsibility or liability that cannot lawfully be excluded or limited.

11. PRIVACY AND TERMS
Use of Farm2Home Direct is also governed by the Farm2Home Direct Privacy Policy and Terms of Service.

12. ELECTRONIC ACCEPTANCE
By selecting all required acknowledgment boxes and pressing "I Agree & Continue," the user confirms that the user has had an opportunity to read this Platform Agreement, understands Farm2Home Direct's role as a technology marketplace, agrees to this Platform Agreement and the Terms of Service, and acknowledges the Privacy Policy.

13. AGREEMENT VERSION
This acceptance applies to Farm2Home Direct Platform Agreement Version 1.0. If a materially updated agreement is issued, Farm2Home Direct may require acceptance of the new version before continued access to applicable services.

BY SELECTING "I AGREE & CONTINUE," YOU ACKNOWLEDGE THAT YOU HAVE READ AND UNDERSTAND THIS FARM2HOME DIRECT PLATFORM AGREEMENT, VERSION 1.0, AND AGREE TO BE BOUND BY ITS TERMS.
`.trim();

function formatLegalDate(value: any) {
  const raw = clean(value);
  if (!raw) return "";
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleString();
}

export default function CustomerRegister() {
  const params = useLocalSearchParams();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [legalAcceptedAt, setLegalAcceptedAt] = useState("");
  const [legalAgreementVersion, setLegalAgreementVersion] = useState(LEGAL_AGREEMENT_VERSION);
  const [ackAgreement, setAckAgreement] = useState(false);
  const [ackPlatformRole, setAckPlatformRole] = useState(false);
  const [ackTermsPrivacy, setAckTermsPrivacy] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [accountId, setAccountId] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryState, setDeliveryState] = useState("");
  const [deliveryZip, setDeliveryZip] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [preferredDeliveryOption, setPreferredDeliveryOption] = useState("delivery");

  const [securityQuestion1, setSecurityQuestion1] = useState("");
  const [securityAnswer1, setSecurityAnswer1] = useState("");
  const [securityQuestion2, setSecurityQuestion2] = useState("");
  const [securityAnswer2, setSecurityAnswer2] = useState("");
  const [securityQuestion3, setSecurityQuestion3] = useState("");
  const [securityAnswer3, setSecurityAnswer3] = useState("");
  const [hasSavedSecurityAnswer1, setHasSavedSecurityAnswer1] = useState(false);
  const [hasSavedSecurityAnswer2, setHasSavedSecurityAnswer2] = useState(false);
  const [hasSavedSecurityAnswer3, setHasSavedSecurityAnswer3] = useState(false);

  const selectedQuestions = useMemo(
    () => [securityQuestion1, securityQuestion2, securityQuestion3].filter(Boolean),
    [securityQuestion1, securityQuestion2, securityQuestion3]
  );

  const customerIsReady = Boolean(customerId && legalAccepted);
  const setupScore = Number(Boolean(customerId)) + Number(legalAccepted);

  useEffect(() => {
    loadSavedCustomer();
  }, []);

  useEffect(() => {
    const returnedCustomerId = String(params?.customerId || params?.customer_id || "");
    const returnedEmail = String(params?.email || "");

    if (returnedCustomerId) setCustomerId(returnedCustomerId);
    if (returnedEmail) setEmail(normalize(returnedEmail));

  }, [params?.customerId, params?.customer_id, params?.email]);

  function goNext() {
    setStep((prev) => Math.min(prev + 1, STEPS.length - 1));
  }

  function goBack() {
    setStep((prev) => Math.max(prev - 1, 0));
  }

  function hydrateCustomer(row: any) {
    const session = buildCustomerSession(row);

    if (session.id) setCustomerId(session.id);
    if (session.profile_id) setProfileId(session.profile_id);
    if (session.account_id) setAccountId(session.account_id);

    if (session.full_name) setFullName(session.full_name);
    if (session.email) setEmail(session.email);
    if (session.phone) setPhone(session.phone);
    if (session.username) setUsername(session.username);

    if (session.delivery_address) setDeliveryAddress(session.delivery_address);
    if (session.delivery_city) setDeliveryCity(session.delivery_city);
    if (session.delivery_state) setDeliveryState(session.delivery_state);
    if (session.delivery_zip) setDeliveryZip(session.delivery_zip);
    if (session.delivery_instructions) setDeliveryInstructions(session.delivery_instructions);
    if (session.preferred_delivery_option) setPreferredDeliveryOption(session.preferred_delivery_option);

    if (row?.security_question_1) setSecurityQuestion1(clean(row.security_question_1));
    if (row?.security_question_2) setSecurityQuestion2(clean(row.security_question_2));
    if (row?.security_question_3) setSecurityQuestion3(clean(row.security_question_3));
    setHasSavedSecurityAnswer1(Boolean(row?.security_answer_1));
    setHasSavedSecurityAnswer2(Boolean(row?.security_answer_2));
    setHasSavedSecurityAnswer3(Boolean(row?.security_answer_3));

    return session;
  }

  function validateForm({ full = false }: { full?: boolean } = {}) {
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      showNotice("Missing Info", "Please enter your name, email, and phone.");
      setStep(0);
      return false;
    }

    if (!normalize(email).includes("@")) {
      showNotice("Invalid Email", "Please enter a valid email address.");
      setStep(0);
      return false;
    }

    if (!username.trim()) {
      showNotice("Username Required", "Please create a username.");
      setStep(0);
      return false;
    }

    if (normalize(username).length < 4) {
      showNotice("Invalid Username", "Username must be at least 4 characters.");
      setStep(0);
      return false;
    }

    if (!customerId) {
      if (!password.trim() || !confirmPassword.trim()) {
        showNotice("Password Required", "Please create and confirm your password.");
        setStep(0);
        return false;
      }

      if (password.trim().length < 6) {
        showNotice("Weak Password", "Password must be at least 6 characters.");
        setStep(0);
        return false;
      }

      if (password.trim() !== confirmPassword.trim()) {
        showNotice("Password Mismatch", "Passwords do not match.");
        setStep(0);
        return false;
      }
    }

    if (full) {
      if (!deliveryAddress.trim() || !deliveryCity.trim() || !deliveryState.trim() || !deliveryZip.trim()) {
        showNotice("Delivery Info Required", "Please enter your delivery address, city, state, and ZIP.");
        setStep(1);
        return false;
      }

      if (selectedQuestions.length !== 3 || new Set(selectedQuestions).size !== 3) {
        showNotice("Security Required", "Please select 3 different security questions.");
        setStep(2);
        return false;
      }

      const missingSecurityAnswers =
        (!securityAnswer1.trim() && !hasSavedSecurityAnswer1) ||
        (!securityAnswer2.trim() && !hasSavedSecurityAnswer2) ||
        (!securityAnswer3.trim() && !hasSavedSecurityAnswer3);

      if (missingSecurityAnswers) {
        showNotice("Security Required", "Please answer all 3 security questions.");
        setStep(2);
        return false;
      }
    }

    return true;
  }

  async function generateCustomerAccountId() {
    try {
      const { data, error } = await supabase.rpc("next_account_id", {
        p_role: "customer",
        p_prefix: "Customer",
      });

      if (!error && data) return String(data);
    } catch (error) {
      console.log("Customer account_id RPC skipped:", error);
    }

    return fallbackCustomerAccountId();
  }

  async function findCustomerByIdOrEmail(
    id?: string,
    targetEmail?: string
  ) {
    const cleanId = clean(id);
    const cleanEmail = normalize(targetEmail);

    if (cleanId) {
      const byId = await supabase
        .from("customers")
        .select("*")
        .eq("id", cleanId)
        .limit(1)
        .maybeSingle();

      if (!byId.error && byId.data) return byId.data;
      if (byId.error) {
        console.log("Customer lookup by id error:", byId.error.message);
      }

      const byCustomerId = await supabase
        .from("customers")
        .select("*")
        .eq("customer_id", cleanId)
        .limit(1)
        .maybeSingle();

      if (!byCustomerId.error && byCustomerId.data) {
        return byCustomerId.data;
      }

      const byAuthUserId = await supabase
        .from("customers")
        .select("*")
        .eq("auth_user_id", cleanId)
        .limit(1)
        .maybeSingle();

      if (!byAuthUserId.error && byAuthUserId.data) {
        return byAuthUserId.data;
      }
    }

    if (cleanEmail) {
      const byEmail = await supabase
        .from("customers")
        .select("*")
        .eq("email", cleanEmail)
        .limit(1)
        .maybeSingle();

      if (!byEmail.error && byEmail.data) return byEmail.data;
      if (byEmail.error) {
        console.log("Customer lookup by email error:", byEmail.error.message);
      }
    }

    return null;
  }

  async function findExistingCustomer(
    cleanEmail: string,
    cleanUsername: string
  ) {
    if (cleanEmail) {
      const byEmail = await supabase
        .from("customers")
        .select("*")
        .eq("email", cleanEmail)
        .limit(1)
        .maybeSingle();

      if (!byEmail.error && byEmail.data) return byEmail.data;
    }

    if (cleanUsername) {
      const byUsername = await supabase
        .from("customers")
        .select("*")
        .eq("username", cleanUsername)
        .limit(1)
        .maybeSingle();

      if (!byUsername.error && byUsername.data) {
        return byUsername.data;
      }
    }

    return null;
  }

  async function saveProfileSafely(payload: any) {
    /*
      Customer registration must not blindly insert/upsert profiles.
      Existing profile rows can have unique email, username, account_id, or
      auth_user_id constraints that produce 409 Conflict.
    */
    const profileId = clean(payload.profile_id || payload.id);
    const authUserId = clean(payload.auth_user_id || payload.id);
    const emailValue = normalize(payload.email);

    let existing: any = null;

    if (profileId) {
      const byId = await supabase
        .from("profiles")
        .select("*")
        .eq("id", profileId)
        .limit(1)
        .maybeSingle();

      if (!byId.error && byId.data) existing = byId.data;
    }

    if (!existing && authUserId) {
      const byAuthId = await supabase
        .from("profiles")
        .select("*")
        .eq("auth_user_id", authUserId)
        .limit(1)
        .maybeSingle();

      if (!byAuthId.error && byAuthId.data) existing = byAuthId.data;
    }

    if (!existing && emailValue) {
      const byEmail = await supabase
        .from("profiles")
        .select("*")
        .eq("email", emailValue)
        .limit(1)
        .maybeSingle();

      if (!byEmail.error && byEmail.data) existing = byEmail.data;
    }

    /*
      Do not create a second profile from this screen when one already exists.
      Also do not overwrite account_id when it could conflict with another role.
    */
    if (existing?.id) {
      return existing;
    }

    const now = new Date().toISOString();
    const insertPayload = {
      id: profileId || authUserId,
      auth_user_id: authUserId || profileId,
      role: "customer",
      full_name: clean(payload.full_name || payload.name),
      email: emailValue,
      phone: clean(payload.phone),
      created_at: now,
      updated_at: now,
    };

    const { data, error } = await supabase
      .from("profiles")
      .insert(insertPayload)
      .select("*")
      .maybeSingle();

    if (error) {
      /*
        If another process created the profile between lookup and insert,
        re-read it instead of treating the conflict as registration failure.
      */
      const errorStatus = Number((error as any)?.status ?? 0);

      if (error.code === "23505" || errorStatus === 409) {
        const retry = await supabase
          .from("profiles")
          .select("*")
          .eq("email", emailValue)
          .limit(1)
          .maybeSingle();

        if (!retry.error && retry.data) return retry.data;
      }

      throw error;
    }

    return data || insertPayload;
  }

  async function saveCustomerRow(customerPayload: any) {
    const existing = await findCustomerByIdOrEmail(
      customerPayload.id,
      customerPayload.email
    );

    if (existing?.id) {
      const updatePayload = {
        ...customerPayload,
        id: undefined,
        customer_id: existing.customer_id || customerPayload.customer_id,
        auth_user_id: existing.auth_user_id || customerPayload.auth_user_id,
        profile_id: existing.profile_id || customerPayload.profile_id,
        created_at: undefined,
      };

      Object.keys(updatePayload).forEach((key) => {
        if (updatePayload[key] === undefined) delete updatePayload[key];
      });

      const { data, error } = await supabase
        .from("customers")
        .update(updatePayload)
        .eq("id", existing.id)
        .select("*")
        .maybeSingle();

      if (error) throw error;
      if (!data?.id) throw new Error("Customer record did not update.");
      return data;
    }

    const { data, error } = await supabase
      .from("customers")
      .insert(customerPayload)
      .select("*")
      .maybeSingle();

    if (error) {
      const errorStatus = Number((error as any)?.status ?? 0);

      if (error.code === "23505" || errorStatus === 409) {
        const retry = await findCustomerByIdOrEmail(
          customerPayload.id,
          customerPayload.email
        );
        if (retry?.id) return retry;
      }

      throw error;
    }

    if (!data?.id) throw new Error("Customer record did not save.");
    return data;
  }

  async function loadLegalAcceptance(userId?: string) {
    const id = clean(userId);
    if (!id) return null;

    const { data, error } = await supabase
      .from("legal_agreement_acceptances")
      .select("id,user_id,role,agreement_type,agreement_version,accepted,accepted_at,created_at")
      .eq("user_id", id)
      .eq("role", "customer")
      .eq("agreement_type", LEGAL_AGREEMENT_TYPE)
      .eq("agreement_version", LEGAL_AGREEMENT_VERSION)
      .eq("accepted", true)
      .maybeSingle();

    if (error) {
      console.log("Customer legal acceptance lookup:", error.message);
      return null;
    }

    if (data) {
      setLegalAccepted(true);
      setLegalAcceptedAt(clean(data.accepted_at));
      setLegalAgreementVersion(clean(data.agreement_version) || LEGAL_AGREEMENT_VERSION);
      setAckAgreement(true);
      setAckPlatformRole(true);
      setAckTermsPrivacy(true);
    }

    return data;
  }

  async function acceptLegalAgreement() {
    if (legalLoading) return;

    if (!ackAgreement || !ackPlatformRole || !ackTermsPrivacy) {
      showNotice(
        "Acknowledgment Required",
        "You must select all three Legal & Agreements acknowledgments before continuing."
      );
      return;
    }

    try {
      setLegalLoading(true);

      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      const authUserId = clean(authData?.user?.id);
      if (!authUserId) throw new Error("You must be signed in before accepting the agreement.");

      const existing = await loadLegalAcceptance(authUserId);
      if (existing) {
        setStep(5);
        return;
      }

      const { data, error } = await supabase
        .from("legal_agreement_acceptances")
        .insert({
          user_id: authUserId,
          role: "customer",
          agreement_type: LEGAL_AGREEMENT_TYPE,
          agreement_version: LEGAL_AGREEMENT_VERSION,
          agreement_text: PLATFORM_AGREEMENT_TEXT,
          agreement_hash: `farm2home-platform-v${LEGAL_AGREEMENT_VERSION}`,
          accepted: true,
          // accepted_at is intentionally omitted.
          // PostgreSQL DEFAULT now() creates the official permanent timestamp.
        })
        .select("id,user_id,role,agreement_type,agreement_version,accepted,accepted_at,created_at")
        .single();

      if (error) {
        if (String(error.code) === "23505") {
          const duplicate = await loadLegalAcceptance(authUserId);
          if (duplicate) {
            setStep(5);
            return;
          }
        }
        throw error;
      }

      setLegalAccepted(true);
      setLegalAcceptedAt(clean(data.accepted_at));
      setLegalAgreementVersion(clean(data.agreement_version) || LEGAL_AGREEMENT_VERSION);

      await AsyncStorage.multiSet([
        ["farm2homeLegalAgreementAccepted", "true"],
        ["farm2homeLegalAgreementVersion", clean(data.agreement_version)],
        ["farm2homeLegalAgreementAcceptedAt", clean(data.accepted_at)],
        ["farm2homeLegalAgreementRole", "customer"],
      ]);

      showNotice(
        "Agreement Accepted",
        `Farm2Home Direct Platform Agreement Version ${LEGAL_AGREEMENT_VERSION} was accepted on ${formatLegalDate(
          data.accepted_at
        )}. The original acceptance record and date cannot be changed from the app.`
      );

      setStep(5);
    } catch (error: any) {
      console.log("Customer legal acceptance error:", error);
      showNotice(
        "Agreement Error",
        error?.message || "Unable to save your Legal & Agreements acknowledgment."
      );
    } finally {
      setLegalLoading(false);
    }
  }

  async function requireLegalBeforeMarketplace(userId?: string) {
    const id = clean(userId);
    if (!id) return false;

    const acceptance = await loadLegalAcceptance(id);
    if (acceptance) return true;

    setStep(4);
    showNotice(
      "Legal Agreement Required",
      "You must review and accept the Farm2Home Direct Platform Agreement before proceeding to the marketplace."
    );
    return false;
  }

  async function loadSavedCustomer() {
    try {
      const saved =
        (await AsyncStorage.getItem("currentCustomer")) ||
        (await AsyncStorage.getItem("farm2homeCurrentCustomer")) ||
        (await AsyncStorage.getItem("pendingCustomer")) ||
        (await AsyncStorage.getItem("currentUser"));

      let localCustomer: any = null;

      if (saved) {
        try {
          localCustomer = JSON.parse(saved);
          hydrateCustomer(localCustomer);
        } catch {
          localCustomer = null;
        }
      }

      const { data: authData } = await supabase.auth.getUser();
      const authId = clean(authData?.user?.id || "");
      const authEmail = normalize(authData?.user?.email || "");

      if (authId) {
        await loadLegalAcceptance(authId);
      }

      const lookupId = clean(
        String(params?.customerId || params?.customer_id || "") ||
          authId ||
          localCustomer?.id ||
          localCustomer?.customerId ||
          customerId
      );

      const lookupEmail = normalize(
        String(params?.email || "") ||
          authEmail ||
          localCustomer?.email ||
          email
      );

      if (!lookupId && !lookupEmail) return;

      const dbCustomer = await findCustomerByIdOrEmail(lookupId, lookupEmail);
      if (dbCustomer) {
        hydrateCustomer(dbCustomer);
        await saveCurrentCustomer(dbCustomer);
      }
    } catch (error) {
      console.log("loadSavedCustomer error:", error);
    }
  }

  async function markCustomerCompleteAndOpenMarketplace(customerIdValue: string) {
    const now = new Date().toISOString();

    const { data: customerRow, error } = await supabase
      .from("customers")
      .select("*")
      .eq("id", customerIdValue)
      .maybeSingle();

    if (error) {
      showNotice("Customer Error", error.message);
      return;
    }

    if (!customerRow) {
      showNotice("Customer Missing", "Customer record was not found.");
      return;
    }

    const { data } = await supabase.auth.getUser();
    if (!data.user || (customerRow.auth_user_id || customerRow.id) !== data.user.id || customerRow.account_active === false) {
      router.replace("/customer/login" as any);
      return;
    }
    const finalCustomer = buildCustomerSession(customerRow);
    await saveCurrentCustomer(finalCustomer);

    const legalOk = await requireLegalBeforeMarketplace(
      clean(finalCustomer.auth_user_id || finalCustomer.id)
    );
    if (!legalOk) return;

    router.replace("/customer/marketplace" as any);
  }

  async function saveCustomerProfileOnly() {
    if (saving) return null;
    if (!validateForm({ full: true })) return null;

    try {
      setSaving(true);

      const saved = await createOrUpdateCustomer();

      if (saved) {
        setStep(4);
      }

      return saved;
    } catch (error: any) {
      showNotice("Save Error", error?.message || "Unable to save customer profile.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function createOrUpdateCustomer() {
    const cleanFullName = clean(fullName);
    const cleanEmail = normalize(email);
    const cleanPhone = clean(phone);
    const cleanUsername = normalize(username);
    const now = new Date().toISOString();

    const existingCustomer = await findExistingCustomer(cleanEmail, cleanUsername);

    let finalCustomerId = clean(customerId || existingCustomer?.id);
    const existingAccountId = clean(existingCustomer?.account_id);
    const requestedAccountId = clean(accountId);

    let finalAccountId = /^Customer_\d+$/i.test(existingAccountId)
      ? existingAccountId
      : /^Customer_\d+$/i.test(requestedAccountId)
      ? requestedAccountId
      : "";

    if (!finalCustomerId) {
      const { data: currentUserData } = await supabase.auth.getUser();

      if (currentUserData?.user?.id) {
        finalCustomerId = currentUserData.user.id;
      }
    }

    if (!finalCustomerId && !existingCustomer?.id) {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: cleanEmail,
        password: clean(password),
        options: {
          data: {
            role: "customer",
            username: cleanUsername,
            full_name: cleanFullName,
            name: cleanFullName,
          },
        },
      });

      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error("Unable to create customer auth account.");

      finalCustomerId = authData.user.id;
    }

    if (!finalCustomerId) {
      finalCustomerId = existingCustomer?.id;
    }

    if (!finalCustomerId) throw new Error("Unable to resolve customer ID.");

    if (!finalAccountId) {
      finalAccountId = await generateCustomerAccountId();
    }

    const { data: verified } = await supabase.auth.getUser();
    if (!verified.user || verified.user.id !== (existingCustomer?.auth_user_id || finalCustomerId)) {
      throw new Error("Confirm your email and sign in to finish your customer profile.");
    }
    if (existingCustomer?.account_active === false) throw new Error("This customer account is disabled.");
    const customerPayload: CustomerRecord = {
      id: finalCustomerId,
      customer_id: finalCustomerId,
      account_id: finalAccountId || null,
      auth_user_id: finalCustomerId,
      profile_id: finalCustomerId,
      role: "customer",

      full_name: cleanFullName,
      name: cleanFullName,
      email: cleanEmail,
      phone: cleanPhone,
      username: cleanUsername,

      delivery_address: deliveryAddress.trim() || existingCustomer?.delivery_address || null,
      delivery_city: deliveryCity.trim() || existingCustomer?.delivery_city || null,
      delivery_state: deliveryState.trim().toUpperCase() || existingCustomer?.delivery_state || null,
      delivery_zip: deliveryZip.trim() || existingCustomer?.delivery_zip || null,
      delivery_instructions: deliveryInstructions.trim() || existingCustomer?.delivery_instructions || null,
      preferred_delivery_option: preferredDeliveryOption || existingCustomer?.preferred_delivery_option || "delivery",

      account_active: true,
      application_complete: true,
      application_submitted: true,
      submitted_at: existingCustomer?.submitted_at || now,

      security_question_1: securityQuestion1 || existingCustomer?.security_question_1 || "",
      security_answer_1: securityAnswer1.trim()
        ? normalizeAnswer(securityAnswer1)
        : existingCustomer?.security_answer_1 || null,
      security_question_2: securityQuestion2 || existingCustomer?.security_question_2 || "",
      security_answer_2: securityAnswer2.trim()
        ? normalizeAnswer(securityAnswer2)
        : existingCustomer?.security_answer_2 || null,
      security_question_3: securityQuestion3 || existingCustomer?.security_question_3 || "",
      security_answer_3: securityAnswer3.trim()
        ? normalizeAnswer(securityAnswer3)
        : existingCustomer?.security_answer_3 || null,

      notifications_enabled: existingCustomer?.notifications_enabled ?? true,
      expo_push_token: existingCustomer?.expo_push_token || "",

      created_at: existingCustomer?.created_at || now,
      updated_at: now,
    };

    const savedProfile = await saveProfileSafely(customerPayload);
    const customerRow = await saveCustomerRow({
      ...customerPayload,
      profile_id: clean(savedProfile?.id || customerPayload.profile_id),
    });

    const finalSession = buildCustomerSession(customerRow);

    hydrateCustomer(finalSession);
    await saveCurrentCustomer(finalSession);

    return finalSession;
  }

  async function openMarketplaceIfReady() {
    if (!customerId) { setStep(3); return; }
    await markCustomerCompleteAndOpenMarketplace(customerId);
  }

  function renderQuestionPicker(
    value: string,
    setValue: (v: string) => void,
    label: string,
    usedValues: string[]
  ) {
    return (
      <View style={styles.questionBlock}>
        <Text style={styles.inputLabel}>{label}</Text>
        <View style={styles.questionGrid}>
          {SECURITY_QUESTIONS.map((question) => {
            const selected = value === question;
            const disabled = !selected && usedValues.includes(question);
            return (
              <TouchableOpacity
                key={question}
                disabled={disabled}
                onPress={() => setValue(question)}
                style={[
                  styles.questionChip,
                  selected && styles.questionChipSelected,
                  disabled && styles.questionChipDisabled,
                ]}
                activeOpacity={0.9}
              >
                <Text
                  style={[
                    styles.questionChipText,
                    selected && styles.questionChipTextSelected,
                    disabled && styles.questionChipTextDisabled,
                  ]}
                >
                  {question}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  function renderStep() {
    if (step === 0) {
      return (
        <View>
          <SectionTitle title="Customer Account" subtitle="Create the marketplace login and primary contact." />

          <Field label="Full Name" value={fullName} onChangeText={setFullName} placeholder="Customer full name" icon="person-outline" />
          <Field label="Email" value={email} onChangeText={(v) => setEmail(normalize(v))} placeholder="customer@email.com" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" />
          <Field label="Phone" value={phone} onChangeText={setPhone} placeholder="(555) 555-5555" icon="call-outline" keyboardType="phone-pad" />
          <Field label="Username" value={username} onChangeText={(v) => setUsername(normalize(v))} placeholder="customer username" icon="at-outline" autoCapitalize="none" />

          {!customerId ? (
            <>
              <Field label="Password" value={password} onChangeText={setPassword} placeholder="Create password" icon="lock-closed-outline" secureTextEntry />
              <Field label="Confirm Password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Confirm password" icon="lock-closed-outline" secureTextEntry />
            </>
          ) : (
            <View style={styles.noticeBox}>
              <Ionicons name="checkmark-circle-outline" size={20} color={COLORS.accent} />
              <Text style={styles.noticeText}>Customer Auth/Profile already exists. Password is managed by Supabase Auth.</Text>
            </View>
          )}
        </View>
      );
    }

    if (step === 1) {
      return (
        <View>
          <SectionTitle title="Delivery Information" subtitle="Save default delivery address for Farm2Home orders." />

          <Field label="Delivery Address" value={deliveryAddress} onChangeText={setDeliveryAddress} placeholder="Street address" icon="location-outline" />
          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Field label="City" value={deliveryCity} onChangeText={setDeliveryCity} placeholder="Detroit" icon="business-outline" />
            </View>
            <View style={styles.col}>
              <Field label="State" value={deliveryState} onChangeText={(v) => setDeliveryState(v.toUpperCase())} placeholder="MI" icon="flag-outline" autoCapitalize="characters" />
            </View>
          </View>
          <Field label="ZIP Code" value={deliveryZip} onChangeText={setDeliveryZip} placeholder="48201" icon="mail-open-outline" keyboardType="numeric" />
          <Field label="Delivery Instructions" value={deliveryInstructions} onChangeText={setDeliveryInstructions} placeholder="Gate code, porch, call on arrival..." icon="reader-outline" />

          <Text style={styles.inputLabel}>Preferred Option</Text>
          <View style={styles.optionRow}>
            {["delivery", "pickup"].map((option) => {
              const active = preferredDeliveryOption === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.optionChip, active && styles.optionChipSelected]}
                  onPress={() => setPreferredDeliveryOption(option)}
                  activeOpacity={0.9}
                >
                  <Ionicons
                    name={option === "delivery" ? "car-outline" : "bag-handle-outline"}
                    size={18}
                    color={active ? COLORS.white : COLORS.primary}
                  />
                  <Text style={[styles.optionText, active && styles.optionTextSelected]}>
                    {option === "delivery" ? "Delivery" : "Pickup"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      );
    }

    if (step === 2) {
      const used1 = [securityQuestion2, securityQuestion3].filter(Boolean);
      const used2 = [securityQuestion1, securityQuestion3].filter(Boolean);
      const used3 = [securityQuestion1, securityQuestion2].filter(Boolean);

      return (
        <View>
          <SectionTitle title="Security Recovery" subtitle="Save three recovery questions. Answers are stored normalized for matching." />

          {renderQuestionPicker(securityQuestion1, setSecurityQuestion1, "Security Question 1", used1)}
          <Field
            label={hasSavedSecurityAnswer1 ? "Answer 1 - saved, enter only to replace" : "Answer 1"}
            value={securityAnswer1}
            onChangeText={setSecurityAnswer1}
            placeholder={hasSavedSecurityAnswer1 ? "Saved answer on file" : "Your answer"}
            icon="key-outline"
            secureTextEntry
          />

          {renderQuestionPicker(securityQuestion2, setSecurityQuestion2, "Security Question 2", used2)}
          <Field
            label={hasSavedSecurityAnswer2 ? "Answer 2 - saved, enter only to replace" : "Answer 2"}
            value={securityAnswer2}
            onChangeText={setSecurityAnswer2}
            placeholder={hasSavedSecurityAnswer2 ? "Saved answer on file" : "Your answer"}
            icon="key-outline"
            secureTextEntry
          />

          {renderQuestionPicker(securityQuestion3, setSecurityQuestion3, "Security Question 3", used3)}
          <Field
            label={hasSavedSecurityAnswer3 ? "Answer 3 - saved, enter only to replace" : "Answer 3"}
            value={securityAnswer3}
            onChangeText={setSecurityAnswer3}
            placeholder={hasSavedSecurityAnswer3 ? "Saved answer on file" : "Your answer"}
            icon="key-outline"
            secureTextEntry
          />
        </View>
      );
    }

    if (step === 3) {
      return (
        <View>
          <SectionTitle title="Free customer account" subtitle="No monthly charge. A 8% service fee ($1.49 minimum) applies to the merchandise subtotal at checkout." />
          <ActionButton title="Save profile and continue" subtitle="Next, review the platform agreement." icon="save-outline" loading={saving} onPress={saveCustomerProfileOnly} />
        </View>
      );
    }

    if (step === 4) {
      return (
        <View>
          <SectionTitle
            title="Legal & Agreements"
            subtitle="Required before proceeding to Farm2Home Direct."
          />

          {legalAccepted ? (
            <View style={styles.legalAcceptedBox}>
              <Ionicons name="checkmark-circle" size={28} color={COLORS.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.legalAcceptedTitle}>Agreement Accepted</Text>
                <Text style={styles.legalAcceptedText}>
                  Farm2Home Direct Platform Agreement Version {legalAgreementVersion}
                </Text>
                <Text style={styles.legalAcceptedText}>
                  Accepted: {formatLegalDate(legalAcceptedAt)}
                </Text>
                <Text style={styles.legalPermanentText}>
                  Your original agreement version and acceptance date are permanently recorded and cannot be changed from the app.
                </Text>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.legalRequiredBox}>
                <Ionicons name="alert-circle-outline" size={22} color={COLORS.warning} />
                <Text style={styles.legalRequiredText}>
                  You must read the agreement and select all three acknowledgments before continuing.
                </Text>
              </View>

              <View style={styles.legalDocument}>
                <Text style={styles.legalDocumentTitle}>Farm2Home Direct Platform Agreement</Text>
                <Text style={styles.legalVersion}>Version {LEGAL_AGREEMENT_VERSION}</Text>
                <View style={styles.legalDivider} />
                <Text style={styles.legalText}>{PLATFORM_AGREEMENT_TEXT}</Text>
              </View>

              <TouchableOpacity
                style={[styles.legalCheckRow, ackAgreement && styles.legalCheckRowSelected]}
                onPress={() => setAckAgreement((value) => !value)}
                activeOpacity={0.85}
              >
                <View style={[styles.legalCheckbox, ackAgreement && styles.legalCheckboxSelected]}>
                  {ackAgreement ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
                </View>
                <Text style={styles.legalCheckText}>
                  I acknowledge that I have read and understand the Farm2Home Direct Platform Agreement.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.legalCheckRow, ackPlatformRole && styles.legalCheckRowSelected]}
                onPress={() => setAckPlatformRole((value) => !value)}
                activeOpacity={0.85}
              >
                <View style={[styles.legalCheckbox, ackPlatformRole && styles.legalCheckboxSelected]}>
                  {ackPlatformRole ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
                </View>
                <Text style={styles.legalCheckText}>
                  I understand that Farm2Home Direct operates as a technology platform connecting customers with independent farmers, freight carriers and drivers.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.legalCheckRow, ackTermsPrivacy && styles.legalCheckRowSelected]}
                onPress={() => setAckTermsPrivacy((value) => !value)}
                activeOpacity={0.85}
              >
                <View style={[styles.legalCheckbox, ackTermsPrivacy && styles.legalCheckboxSelected]}>
                  {ackTermsPrivacy ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.legalCheckText}>
                    I agree to the Terms of Service and acknowledge the Privacy Policy.
                  </Text>
                  <View style={styles.legalLinksRow}>
                    <TouchableOpacity onPress={() => router.push("/terms" as any)}>
                      <Text style={styles.legalLink}>Terms of Service</Text>
                    </TouchableOpacity>
                    <Text style={styles.legalLinkDivider}>â€¢</Text>
                    <TouchableOpacity onPress={() => router.push("/privacy" as any)}>
                      <Text style={styles.legalLink}>Privacy Policy</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.legalAgreeButton,
                  (!ackAgreement || !ackPlatformRole || !ackTermsPrivacy || legalLoading) &&
                    styles.legalAgreeButtonDisabled,
                ]}
                disabled={!ackAgreement || !ackPlatformRole || !ackTermsPrivacy || legalLoading}
                onPress={acceptLegalAgreement}
                activeOpacity={0.9}
              >
                {legalLoading ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={21} color={COLORS.white} />
                    <Text style={styles.legalAgreeButtonText}>I Agree & Continue</Text>
                  </>
                )}
              </TouchableOpacity>

              <Text style={styles.legalNotice}>
                Your official acceptance date is generated by the database. The original acceptance record is not editable from your profile.
              </Text>
            </>
          )}

          {legalAccepted ? (
            <TouchableOpacity style={styles.primaryButton} onPress={() => setStep(5)} activeOpacity={0.9}>
              <Text style={styles.primaryButtonText}>Continue to Review</Text>
              <Ionicons name="arrow-forward-outline" size={19} color={COLORS.white} />
            </TouchableOpacity>
          ) : null}
        </View>
      );
    }

    return (
      <View>
        <SectionTitle title="Review & Open Marketplace" subtitle="Confirm saved customer fields and marketplace access." />

        <ReviewRow label="Customer" value={fullName} />
        <ReviewRow label="Email" value={email} />
        <ReviewRow label="Phone" value={phone} />
        <ReviewRow label="Delivery" value={`${deliveryAddress || "No address"} ${deliveryCity ? `, ${deliveryCity}` : ""}`} />
          <ReviewRow label="Account" value="Free" />

        <View style={styles.noticeBox}>
          <Ionicons
            name={customerIsReady ? "checkmark-circle-outline" : "warning-outline"}
            size={20}
            color={customerIsReady ? COLORS.accent : COLORS.warning}
          />
          <Text style={styles.noticeText}>
            {customerIsReady
                ? "Your customer profile and agreement are ready."
                : "Save your profile and review the platform agreement."}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.primaryButton, saving && styles.disabledButton]}
          onPress={openMarketplaceIfReady}
          disabled={saving}
          activeOpacity={0.9}
        >
          {saving ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <>
              <Ionicons name="storefront-outline" size={18} color={COLORS.white} />
              <Text style={styles.primaryButtonText}>Open Marketplace</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.navy} />

      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.shell}>
            <View style={styles.sidebar}>
              <View style={styles.brandRow}>
                <View style={styles.brandIcon}>
                  <Ionicons name="basket-outline" size={28} color={COLORS.white} />
                </View>
                <View>
                  <Text style={styles.brandTitle}>Farm2Home</Text>
                  <Text style={styles.brandSubtitle}>Customer Market</Text>
                </View>
              </View>

              <View style={styles.sideDivider} />

              <View style={styles.scoreCard}>
                <Text style={styles.scoreLabel}>Setup Progress</Text>
              <Text style={styles.scoreValue}>{setupScore}/2</Text>
                <Text style={styles.scoreHint}>
                Customer profile and platform agreement.
                </Text>
              </View>

              {STEPS.map((item, index) => {
                const active = index === step;
                const done = index < step;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.stepNav, active && styles.stepNavActive]}
                    onPress={() => {
                      if (index >= 5 && !legalAccepted) {
                        setStep(4);
                        showNotice(
                          "Legal Agreement Required",
                          "You must accept Legal & Agreements before proceeding to Review."
                        );
                        return;
                      }
                      setStep(index);
                    }}
                    activeOpacity={0.9}
                  >
                    <View style={[styles.stepNavIcon, active && styles.stepNavIconActive, done && styles.stepNavIconDone]}>
                      <Ionicons name={done ? "checkmark-outline" : (item.icon as any)} size={18} color={active || done ? COLORS.white : COLORS.primary} />
                    </View>
                    <Text style={[styles.stepNavText, active && styles.stepNavTextActive]}>{item.title}</Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity style={styles.homeButton} onPress={() => router.replace("/" as any)} activeOpacity={0.9}>
                <Ionicons name="home-outline" size={18} color={COLORS.primary} />
                <Text style={styles.homeButtonText}>Back to Home</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.main}>
              <View style={styles.topPanel}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.eyebrow}>Customer Registration</Text>
                  <Text style={styles.pageTitle}>Customer Marketplace Setup</Text>
                  <Text style={styles.pageSubtitle}>
                  Create a free account to shop from local farms.
                  </Text>
                </View>

                <TouchableOpacity style={styles.loginButton} onPress={() => router.replace("/customer/login" as any)} activeOpacity={0.9}>
                  <Ionicons name="log-in-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.loginButtonText}>Customer Login</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.metricsRow}>
                <MetricCard icon="person-outline" label="Customer" value={customerId ? "Found" : "Missing"} />
                <MetricCard icon="storefront-outline" label="Marketplace" value={customerIsReady ? "Ready" : "Locked"} />
              </View>

              <View style={styles.card}>

                {renderStep()}

                <View style={styles.footerNav}>
                  <TouchableOpacity
                    style={[styles.navButton, step === 0 && styles.disabledButton]}
                    onPress={goBack}
                    disabled={step === 0}
                    activeOpacity={0.9}
                  >
                    <Ionicons name="arrow-back-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.navButtonText}>Back</Text>
                  </TouchableOpacity>

                  {step < STEPS.length - 1 ? (
                    <TouchableOpacity style={styles.primaryButtonSmall} onPress={goNext} activeOpacity={0.9}>
                      <Text style={styles.primaryButtonText}>Next</Text>
                      <Ionicons name="arrow-forward-outline" size={18} color={COLORS.white} />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.primaryButtonSmall, saving && styles.disabledButton]}
                      onPress={openMarketplaceIfReady}
                      disabled={saving}
                      activeOpacity={0.9}
                    >
                      {saving ? (
                        <ActivityIndicator color={COLORS.white} />
                      ) : (
                        <>
                          <Text style={styles.primaryButtonText}>Marketplace</Text>
                          <Ionicons name="storefront-outline" size={18} color={COLORS.white} />
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionSubtitle}>{subtitle}</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  icon,
  keyboardType,
  autoCapitalize,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  icon: keyof typeof Ionicons.glyphMap;
  keyboardType?: any;
  autoCapitalize?: any;
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.inputShell}>
        <Ionicons name={icon} size={18} color={COLORS.muted} />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize || "none"}
          autoCorrect={false}
          secureTextEntry={secureTextEntry}
        />
      </View>
    </View>
  );
}

function ActionButton({
  title,
  subtitle,
  icon,
  loading,
  onPress,
  secondary,
}: {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.actionButton, secondary && styles.actionButtonSecondary, loading && styles.disabledButton]}
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.9}
    >
      <View style={[styles.actionIcon, secondary && styles.actionIconSecondary]}>
        {loading ? (
          <ActivityIndicator color={secondary ? COLORS.primary : COLORS.white} />
        ) : (
          <Ionicons name={icon} size={19} color={secondary ? COLORS.primary : COLORS.white} />
        )}
      </View>

      <View style={{ flex: 1 }}>
        <Text style={[styles.actionTitle, secondary && styles.actionTitleSecondary]}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>

      <Ionicons name="chevron-forward-outline" size={20} color={secondary ? COLORS.primary : COLORS.white} />
    </TouchableOpacity>
  );
}

function MetricCard({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.metricCard}>
      <View style={styles.metricIcon}>
        <Ionicons name={icon} size={20} color={COLORS.primary} />
      </View>
      <View>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricValue}>{value}</Text>
      </View>
    </View>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reviewRow}>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value || "Missing"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  keyboard: { flex: 1, backgroundColor: COLORS.bg },
  content: { flexGrow: 1 },
  shell: {
    flexDirection: Platform.OS === "web" ? "row" : "column",
    minHeight: "100%",
  },
  sidebar: {
    width: Platform.OS === "web" ? 270 : "100%",
    backgroundColor: COLORS.navy,
    padding: 16,
    gap: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
  brandIcon: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: "900",
  },
  brandSubtitle: {
    color: "#A5B4FC",
    fontSize: 12,
    fontWeight: "800",
  },
  sideDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.12)",
    marginVertical: 8,
  },
  scoreCard: {
    backgroundColor: "#111827",
    borderRadius: 18,
    padding: 16,
    marginBottom: 2,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  scoreLabel: {
    color: "#CBD5E1",
    fontSize: 12,
    fontWeight: "900",
  },
  scoreValue: {
    color: COLORS.white,
    fontSize: 32,
    fontWeight: "900",
    marginTop: 6,
  },
  scoreHint: {
    color: "#A5B4FC",
    lineHeight: 18,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  stepNav: {
    backgroundColor: "#111827",
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  stepNavActive: {
    borderColor: COLORS.primary,
    backgroundColor: "#172033",
  },
  stepNavIcon: {
    width: 30,
    height: 30,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNavIconActive: {
    backgroundColor: COLORS.primary,
  },
  stepNavIconDone: {
    backgroundColor: COLORS.accent,
  },
  stepNavText: {
    color: "#CBD5E1",
    fontWeight: "900",
  },
  stepNavTextActive: {
    color: COLORS.white,
  },
  homeButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "rgba(99,91,255,0.55)",
    borderRadius: 14,
    padding: 13,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  homeButtonText: {
    color: COLORS.white,
    fontWeight: "900",
  },
  main: {
    flex: 1,
    padding: 16,
  },
  topPanel: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 18,
    flexDirection: Platform.OS === "web" ? "row" : "column",
    gap: 12,
    alignItems: Platform.OS === "web" ? "center" : "stretch",
    marginBottom: 14,
  },
  eyebrow: {
    color: COLORS.primary,
    textTransform: "uppercase",
    letterSpacing: 1,
    fontSize: 12,
    fontWeight: "900",
  },
  pageTitle: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: "900",
    marginTop: 4,
  },
  pageSubtitle: {
    color: COLORS.muted,
    lineHeight: 20,
    fontWeight: "700",
    marginTop: 4,
  },
  loginButton: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  loginButtonText: {
    color: COLORS.primary,
    fontWeight: "900",
  },
  metricsRow: {
    flexDirection: Platform.OS === "web" ? "row" : "column",
    gap: 12,
    marginBottom: 14,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  metricIcon: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  metricLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  metricValue: {
    color: COLORS.text,
    fontWeight: "900",
    marginTop: 3,
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 18,
  },
  processingBox: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 16,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  processingText: {
    color: COLORS.primary,
    fontWeight: "900",
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: COLORS.muted,
    fontWeight: "700",
    marginTop: 4,
    lineHeight: 20,
  },
  fieldWrap: {
    marginBottom: 13,
  },
  inputLabel: {
    color: COLORS.text,
    fontWeight: "900",
    marginBottom: 7,
  },
  inputShell: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    paddingHorizontal: 12,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  input: {
    flex: 1,
    color: COLORS.text,
    fontWeight: "700",
    paddingVertical: 12,
  },
  twoCol: {
    flexDirection: Platform.OS === "web" ? "row" : "column",
    gap: 12,
  },
  col: {
    flex: 1,
  },
  optionRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  optionChip: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  optionChipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  optionText: {
    color: COLORS.primary,
    fontWeight: "900",
  },
  optionTextSelected: {
    color: COLORS.white,
  },
  questionBlock: {
    marginBottom: 12,
  },
  questionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  questionChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  questionChipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  questionChipDisabled: {
    opacity: 0.45,
  },
  questionChipText: {
    color: COLORS.primary,
    fontWeight: "900",
    fontSize: 12,
  },
  questionChipTextSelected: {
    color: COLORS.white,
  },
  questionChipTextDisabled: {
    color: COLORS.muted,
  },
  noticeBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 13,
    flexDirection: "row",
    gap: 9,
    alignItems: "center",
    marginBottom: 12,
  },
  noticeText: {
    color: COLORS.muted,
    flex: 1,
    fontWeight: "700",
    lineHeight: 19,
  },
  statusList: {
    gap: 9,
    marginBottom: 14,
  },
  statusRow: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusIcon: {
    width: 30,
    height: 30,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statusGood: {
    backgroundColor: COLORS.accent,
  },
  statusMissing: {
    backgroundColor: COLORS.surface2,
  },
  statusLabel: {
    color: COLORS.text,
    fontWeight: "900",
  },
  statusValue: {
    color: COLORS.muted,
    fontWeight: "700",
    marginTop: 2,
  },
  actionButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 15,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actionButtonSecondary: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.17)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionIconSecondary: {
    backgroundColor: COLORS.white,
  },
  actionTitle: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: "900",
  },
  actionTitleSecondary: {
    color: COLORS.primary,
  },
  actionSubtitle: {
    color: COLORS.muted,
    fontWeight: "700",
    marginTop: 2,
    lineHeight: 18,
  },
  reviewRow: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 13,
    marginBottom: 9,
  },
  reviewLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  reviewValue: {
    color: COLORS.text,
    fontWeight: "900",
    marginTop: 3,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    padding: 15,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  primaryButtonSmall: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontWeight: "900",
  },
  footerNav: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 18,
    paddingTop: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  navButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.white,
  },
  navButtonText: {
    color: COLORS.primary,
    fontWeight: "900",
  },
  disabledButton: {
    opacity: 0.55,
  },

  legalAcceptedBox: {
    backgroundColor: "#ECFDF3",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  legalAcceptedTitle: {
    color: "#047857",
    fontSize: 16,
    fontWeight: "900",
  },
  legalAcceptedText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 3,
  },
  legalPermanentText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 18,
    marginTop: 6,
  },
  legalRequiredBox: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 16,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 14,
  },
  legalRequiredText: {
    flex: 1,
    color: "#92400E",
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 19,
  },
  legalDocument: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },
  legalDocumentTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "900",
  },
  legalVersion: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "900",
    marginTop: 4,
  },
  legalDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },
  legalText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 21,
  },
  legalCheckRow: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 13,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    marginBottom: 10,
  },
  legalCheckRowSelected: {
    backgroundColor: "#ECFDF3",
    borderColor: "#86EFAC",
  },
  legalCheckbox: {
    width: 25,
    height: 25,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#98A2B3",
    backgroundColor: COLORS.white,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  legalCheckboxSelected: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  legalCheckText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 20,
  },
  legalLinksRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
    flexWrap: "wrap",
  },
  legalLink: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "900",
    textDecorationLine: "underline",
  },
  legalLinkDivider: {
    color: COLORS.muted,
    fontWeight: "900",
  },
  legalAgreeButton: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: COLORS.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 5,
  },
  legalAgreeButtonDisabled: {
    opacity: 0.45,
  },
  legalAgreeButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: "900",
  },
  legalNotice: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 17,
    textAlign: "center",
    marginTop: 9,
    marginBottom: 14,
  },

});
