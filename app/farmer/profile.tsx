import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config/api";
import { supabase } from "../data/supabaseClient";
const COLORS = {
  bg: "#F8FAF5",
  card: "#FFFFFF",
  text: "#172017",
  muted: "#6B7280",
  border: "#E3E8DD",
  primary: "#2E7D32",
  primaryDark: "#14532D",
  soft: "#EEF5EA",
  white: "#FFFFFF",
  dark: "#111827",
  danger: "#DC2626",
  dangerSoft: "#FEE2E2",
  orangeSoft: "#FFF3DE",
};
function clean(value: unknown) {
  return String(value ?? "").trim();
}
function normalize(value: unknown) {
  return clean(value).toLowerCase();
}
function isStripeSubscriptionId(value: unknown) {
  return clean(value).startsWith("sub_");
}
function getStripeSubscriptionId(farmer: any) {
  return clean(
    farmer?.stripe_subscription_id ||
      farmer?.stripeSubscriptionId ||
      farmer?.subscription_id ||
      farmer?.subscriptionId
  );
}
function getMembershipStatus(farmer: any) {
  return clean(
    farmer?.membership_status ||
      farmer?.membershipStatus ||
      farmer?.subscription_status ||
      farmer?.subscriptionStatus ||
      "not_started"
  );
}
function getCurrentPeriodEnd(farmer: any) {
  return clean(farmer?.current_period_end || farmer?.currentPeriodEnd);
}
function cancellationScheduled(farmer: any) {
  return Boolean(farmer?.cancel_at_period_end || farmer?.cancelAtPeriodEnd);
}

function hasPaidFarmerSubscription(farmer: any) {
  const subscriptionId = getStripeSubscriptionId(farmer);
  const status = normalize(
    farmer?.subscription_status ||
      farmer?.subscriptionStatus ||
      farmer?.membership_status ||
      farmer?.membershipStatus
  );
  return (
    isStripeSubscriptionId(subscriptionId) &&
    ["active", "trialing", "past_due"].includes(status)
  );
}
function hasCompletedFirstSale(farmer: any) {
  if (
    farmer?.first_sale_completed === true ||
    farmer?.firstSaleCompleted === true
  ) {
    return true;
  }
  if (clean(farmer?.first_sale_at || farmer?.firstSaleAt)) {
    return true;
  }
  const salesCount = Number(
    farmer?.completed_sales_count ??
      farmer?.completedSalesCount ??
      farmer?.total_sales_count ??
      farmer?.totalSalesCount ??
      0
  );
  return Number.isFinite(salesCount) && salesCount > 0;
}
function getFarmerMembershipDisplay(farmer: any) {
  if (cancellationScheduled(farmer)) return "Cancellation Scheduled";
  if (hasPaidFarmerSubscription(farmer)) return "Active";
  if (hasCompletedFirstSale(farmer)) return "Activation Required";
  return "Free Until First Sale";
}
function getFirstSaleDate(farmer: any) {
  return clean(farmer?.first_sale_at || farmer?.firstSaleAt);
}
function getAccountId(farmer: any) {
  return clean(farmer?.account_id || farmer?.accountId) || "Not assigned";
}
async function parseApiResponse(response: Response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {
      success: false,
      error: text || "Invalid backend response.",
    };
  }
}
export default function FarmerProfileScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [farmer, setFarmer] = useState<any>(null);
  const [farmerId, setFarmerId] = useState("");
  const [farmName, setFarmName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [internalDriversEnabled, setInternalDriversEnabled] = useState(false);
  const [postToFarm2Driver, setPostToFarm2Driver] = useState(true);
  const [autoFreightHay, setAutoFreightHay] = useState(true);
  const [autoFreightLivestock, setAutoFreightLivestock] = useState(true);
  const [deliveryRadius, setDeliveryRadius] = useState("25");
  const [costPerMile, setCostPerMile] = useState("2.50");
  const [minimumDeliveryFee, setMinimumDeliveryFee] = useState("15.00");
  const [driverName, setDriverName] = useState("");
  const [driverEmail, setDriverEmail] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [drivers, setDrivers] = useState<any[]>([]);

  useEffect(() => {
    loadProfile();
  }, []);
  const readiness = useMemo(() => {
    const checks = [
      Boolean(farmName.trim()),
      Boolean(ownerName.trim()),
      Boolean(email.trim()),
      Boolean(phone.trim()),
      pickupEnabled || deliveryEnabled,
    ];
    const complete = checks.filter(Boolean).length;
    return {
      complete,
      total: checks.length,
      percent: Math.round((complete / checks.length) * 100),
    };
  }, [farmName, ownerName, email, phone, pickupEnabled, deliveryEnabled]);
  async function loadProfile() {
    try {
      setLoading(true);
      const saved =
        (await AsyncStorage.getItem("currentFarmer")) ||
        (await AsyncStorage.getItem("farm2homeCurrentFarmer")) ||
        (await AsyncStorage.getItem("farm2homeFarmerSession")) ||
        (await AsyncStorage.getItem("currentUser"));
      if (!saved) {
        router.replace("/farmer/login" as any);
        return;
      }
      const parsed = JSON.parse(saved);
      const id = parsed.id || parsed.farmerId || parsed.farmer_id || parsed.profile_id;
      if (!id) {
        router.replace("/farmer/login" as any);
        return;
      }
      setFarmerId(id);
      let latestFarmer = parsed;
      const { data: farmerRow } = await supabase
        .from("farmers")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (farmerRow) {
        latestFarmer = {
          ...parsed,
          ...farmerRow,
          id: farmerRow.id,
          farmerId: farmerRow.id,
          farmer_id: farmerRow.farmer_id || farmerRow.id,
        };
      }
      // Pull the latest Stripe membership/cancellation state when available.
      try {
        const subscriptionFilters = [
          `farmer_id.eq.${id}`,
          latestFarmer?.email
            ? `farmer_email.eq.${String(latestFarmer.email).toLowerCase()}`
            : "",
          latestFarmer?.email
            ? `email.eq.${String(latestFarmer.email).toLowerCase()}`
            : "",
        ]
          .filter(Boolean)
          .join(",");
        if (subscriptionFilters) {
          const { data: subscriptionRows } = await supabase
            .from("farmer_subscriptions")
            .select("*")
            .or(subscriptionFilters)
            .order("updated_at", { ascending: false })
            .limit(1);
          const subscriptionRow = Array.isArray(subscriptionRows)
            ? subscriptionRows[0]
            : null;
          if (subscriptionRow) {
            latestFarmer = {
              ...latestFarmer,
              stripe_customer_id:
                subscriptionRow.stripe_customer_id ||
                latestFarmer.stripe_customer_id,
              stripe_subscription_id:
                subscriptionRow.stripe_subscription_id ||
                subscriptionRow.subscription_id ||
                latestFarmer.stripe_subscription_id ||
                latestFarmer.subscription_id,
              subscription_id:
                subscriptionRow.subscription_id ||
                subscriptionRow.stripe_subscription_id ||
                latestFarmer.subscription_id ||
                latestFarmer.stripe_subscription_id,
              subscription_status:
                subscriptionRow.subscription_status ||
                subscriptionRow.status ||
                latestFarmer.subscription_status,
              membership_status:
                subscriptionRow.membership_status ||
                subscriptionRow.subscription_status ||
                subscriptionRow.status ||
                latestFarmer.membership_status,
              cancel_at_period_end:
                subscriptionRow.cancel_at_period_end ??
                latestFarmer.cancel_at_period_end ??
                false,
              current_period_end:
                subscriptionRow.current_period_end ||
                latestFarmer.current_period_end ||
                null,
            };
          }
        }
      } catch (error: any) {
        console.log(
          "farmer_subscriptions load skipped:",
          error?.message || error
        );
      }
      setFarmer(latestFarmer);
      setFarmName(
        latestFarmer.farmName ||
          latestFarmer.farm_name ||
          latestFarmer.businessName ||
          latestFarmer.business_name ||
          latestFarmer.name ||
          ""
      );
      setOwnerName(latestFarmer.ownerName || latestFarmer.owner_name || "");
      setEmail(String(latestFarmer.email || latestFarmer.farmer_email || "").toLowerCase());
      setPhone(latestFarmer.phone || "");
      const { data: settings } = await supabase
        .from("farmer_delivery_settings")
        .select("*")
        .eq("farmer_id", id)
        .maybeSingle();
      if (settings) {
        setPickupEnabled(settings.pickup_enabled !== false);
        setDeliveryEnabled(settings.delivery_enabled !== false);
        setInternalDriversEnabled(Boolean(settings.internal_drivers_enabled));
        setPostToFarm2Driver(
          settings.post_to_farm2driver_if_no_internal_driver !== false
        );
        setAutoFreightHay(settings.hay_freight_enabled !== false);
        setAutoFreightLivestock(settings.livestock_freight_enabled !== false);
        setDeliveryRadius(String(settings.delivery_radius_miles || 25));
        setCostPerMile(String(settings.cost_per_mile || 2.5));
        setMinimumDeliveryFee(String(settings.minimum_delivery_fee || 15));
      }
      const { data: driverRows } = await supabase
        .from("farmer_internal_drivers")
        .select("*")
        .eq("farmer_id", id)
        .eq("active", true)
        .order("created_at", { ascending: false });
      setDrivers(Array.isArray(driverRows) ? driverRows : []);
    } catch (error: any) {
      Alert.alert("Profile Error", error?.message || "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile() {
    try {
      setSaving(true);
      if (!farmerId) {
        Alert.alert("Session Error", "Please login again.");
        router.replace("/farmer/login" as any);
        return;
      }
      if (!farmName.trim() || !ownerName.trim() || !email.trim()) {
        Alert.alert("Missing Details", "Farm name, owner name, and email are required.");
        return;
      }
      if (!pickupEnabled && !deliveryEnabled) {
        Alert.alert("Fulfillment Needed", "Enable pickup, delivery, or both.");
        return;
      }
      const now = new Date().toISOString();
      const updatedFarmer = {
        ...farmer,
        id: farmerId,
        farmerId,
        farmer_id: farmerId,
        farmName: farmName.trim(),
        farm_name: farmName.trim(),
        businessName: farmName.trim(),
        business_name: farmName.trim(),
        ownerName: ownerName.trim(),
        owner_name: ownerName.trim(),
        email: email.trim().toLowerCase(),
        farmer_email: email.trim().toLowerCase(),
        phone: phone.trim(),
        updatedAt: now,
        updated_at: now,
      };
      await AsyncStorage.multiSet([
        ["currentFarmer", JSON.stringify(updatedFarmer)],
        ["farm2homeCurrentFarmer", JSON.stringify(updatedFarmer)],
        ["farm2homeFarmerSession", JSON.stringify(updatedFarmer)],
        ["currentUser", JSON.stringify(updatedFarmer)],
        ["userRole", "farmer"],
        ["currentUserRole", "farmer"],
      ]);
      await supabase
        .from("farmers")
        .update({
          farm_name: farmName.trim(),
          business_name: farmName.trim(),
          owner_name: ownerName.trim(),
          email: email.trim().toLowerCase(),
          farmer_email: email.trim().toLowerCase(),
          phone: phone.trim(),
          updated_at: now,
        })
        .eq("id", farmerId);
      await supabase.from("farmer_delivery_settings").upsert(
        {
          farmer_id: farmerId,
          pickup_enabled: pickupEnabled,
          delivery_enabled: deliveryEnabled,
          internal_drivers_enabled: internalDriversEnabled,
          post_to_farm2driver_if_no_internal_driver: postToFarm2Driver,
          delivery_radius_miles: Number(deliveryRadius || 25),
          cost_per_mile: Number(costPerMile || 2.5),
          minimum_delivery_fee: Number(minimumDeliveryFee || 15),
          livestock_freight_enabled: autoFreightLivestock,
          hay_freight_enabled: autoFreightHay,
          updated_at: now,
        },
        { onConflict: "farmer_id" }
      );
      setFarmer(updatedFarmer);
      Alert.alert("Saved", "Farmer profile and market operations settings were saved.");
    } catch (error: any) {
      Alert.alert("Save Error", error?.message || "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  }
  async function addInternalDriver() {
    if (!driverName.trim()) {
      Alert.alert("Missing Driver Name", "Enter the driver name.");
      return;
    }
    try {
      const { error } = await supabase.from("farmer_internal_drivers").insert({
        farmer_id: farmerId,
        driver_name: driverName.trim(),
        driver_email: driverEmail.trim().toLowerCase(),
        driver_phone: driverPhone.trim(),
        active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setDriverName("");
      setDriverEmail("");
      setDriverPhone("");
      await loadProfile();
      Alert.alert("Driver Added", "Internal driver was added to your farm team.");
    } catch (error: any) {
      Alert.alert("Driver Error", error?.message || "Unable to add driver.");
    }
  }
  async function removeDriver(driverId: string) {
    Alert.alert("Remove Driver", "Remove this driver from your farm team?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await supabase
              .from("farmer_internal_drivers")
              .update({
                active: false,
                updated_at: new Date().toISOString(),
              })
              .eq("id", driverId);
            await loadProfile();
          } catch (error: any) {
            Alert.alert("Remove Error", error?.message || "Unable to remove driver.");
          }
        },
      },
    ]);
  }
  async function cancelSubscription() {
    if (!farmerId || cancelLoading) return;
    const subscriptionId = getStripeSubscriptionId(farmer);
    if (!isStripeSubscriptionId(subscriptionId)) {
      Alert.alert(
        "No Subscription",
        "No active farmer subscription was found. Please make sure the farmer membership is connected to Stripe."
      );
      return;
    }
    if (cancellationScheduled(farmer)) {
      const periodEnd = getCurrentPeriodEnd(farmer);
      Alert.alert(
        "Cancellation Already Scheduled",
        periodEnd
          ? `Your farmer membership is already scheduled to end on ${new Date(
              periodEnd
            ).toLocaleDateString()}.`
          : "Your farmer membership is already scheduled for cancellation."
      );
      return;
    }
    Alert.alert(
      "Cancel Farmer Subscription",
      "Your Farm2Home Direct farmer membership will stay active until the end of the current billing period and will not renew.",
      [
        {
          text: "Keep Subscription",
          style: "cancel",
        },
        {
          text: "Cancel Subscription",
          style: "destructive",
          onPress: async () => {
            try {
              setCancelLoading(true);
              const response = await fetch(
                `${API_BASE_URL}/payments/cancel-subscription`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    role: "farmer",
                    userId: farmerId,
                    farmerId,
                    farmer_id: farmerId,
                    subscriptionId,
                    subscription_id: subscriptionId,
                    stripeSubscriptionId: subscriptionId,
                    stripe_subscription_id: subscriptionId,
                    cancelAtPeriodEnd: true,
                    cancel_at_period_end: true,
                  }),
                }
              );
              const data = await parseApiResponse(response);
              if (!response.ok || data.error) {
                throw new Error(
                  data.error ||
                    data.message ||
                    "Unable to cancel the farmer subscription."
                );
              }
              const periodEnd =
                clean(
                  data.currentPeriodEnd ||
                    data.current_period_end ||
                    getCurrentPeriodEnd(farmer)
                ) || null;
              const now = new Date().toISOString();
              const updatedFarmer = {
                ...farmer,
                cancel_at_period_end: true,
                cancelAtPeriodEnd: true,
                current_period_end: periodEnd,
                currentPeriodEnd: periodEnd,
                updated_at: now,
                updatedAt: now,
              };
              // Do not mark the farmer inactive yet. Access continues
              // through the already-paid billing period.
              try {
                const { error } = await supabase
                  .from("farmers")
                  .update({
                    cancel_at_period_end: true,
                    current_period_end: periodEnd,
                    updated_at: now,
                  })
                  .eq("id", farmerId);
                if (error) {
                  console.log(
                    "farmers cancellation sync skipped:",
                    error.message
                  );
                }
              } catch (error: any) {
                console.log(
                  "farmers cancellation sync skipped:",
                  error?.message || error
                );
              }
              try {
                let updateQuery = supabase
                  .from("farmer_subscriptions")
                  .update({
                    cancel_at_period_end: true,
                    current_period_end: periodEnd,
                    updated_at: now,
                  });
                // Prefer Stripe subscription ID so the exact membership row is updated.
                updateQuery = updateQuery.eq(
                  "stripe_subscription_id",
                  subscriptionId
                );
                const { error } = await updateQuery;
                if (error) {
                  console.log(
                    "farmer_subscriptions cancellation sync skipped:",
                    error.message
                  );
                }
              } catch (error: any) {
                console.log(
                  "farmer_subscriptions cancellation sync skipped:",
                  error?.message || error
                );
              }
              await AsyncStorage.multiSet([
                ["currentFarmer", JSON.stringify(updatedFarmer)],
                ["farm2homeCurrentFarmer", JSON.stringify(updatedFarmer)],
                ["farm2homeFarmerSession", JSON.stringify(updatedFarmer)],
                ["currentUser", JSON.stringify(updatedFarmer)],
              ]);
              setFarmer(updatedFarmer);
              Alert.alert(
                "Cancellation Scheduled",
                periodEnd
                  ? `Your farmer membership will remain active until ${new Date(
                      periodEnd
                    ).toLocaleDateString()}. It will not renew after that date.`
                  : "Your farmer membership will remain active through the current billing period and will not renew."
              );
            } catch (error: any) {
              console.log("cancelSubscription error:", error);
              Alert.alert(
                "Cancel Subscription Error",
                error?.message || "Unable to cancel the farmer subscription."
              );
            } finally {
              setCancelLoading(false);
            }
          },
        },
      ]
    );
  }
  function confirmDeleteAccount() {
    if (!farmerId || deleteLoading) return;
    Alert.alert(
      "Permanently Delete Farmer Account",
      "Deleting your Farm2Home farmer account is permanent. Farm2Home will request deletion of your Stripe subscription/customer records, Stripe Connect payout account if one exists, Supabase farmer/profile records, and Supabase authentication account. This cannot be undone.",
      [
        {
          text: "Keep Account",
          style: "cancel",
        },
        {
          text: "Continue",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Final Confirmation",
              "Are you absolutely sure you want to permanently delete this farmer account, store profile, and connected Farm2Home billing records?",
              [
                {
                  text: "Cancel",
                  style: "cancel",
                },
                {
                  text: "Delete Permanently",
                  style: "destructive",
                  onPress: deleteFarmerAccount,
                },
              ]
            );
          },
        },
      ]
    );
  }
  async function deleteFarmerAccount() {
    if (!farmerId || deleteLoading) return;
    try {
      setDeleteLoading(true);
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session?.access_token || !session.user?.id) {
        throw new Error(
          "Your login session has expired. Please sign in again before deleting your account."
        );
      }
      const stripeCustomerId = clean(
        farmer?.stripe_customer_id || farmer?.stripeCustomerId
      );
      const stripeSubscriptionId = getStripeSubscriptionId(farmer);
      const stripeAccountId = clean(
        farmer?.stripe_account_id ||
          farmer?.stripeAccountId ||
          farmer?.connect_account_id ||
          farmer?.connectAccountId
      );
      /*
       * Stripe secret keys and the Supabase service_role key must remain
       * on the Farm2Home backend. The backend must verify this Bearer token
       * and derive the authenticated user before performing deletion.
       */
      const response = await fetch(`${API_BASE_URL}/account/delete`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          role: "farmer",
          userId: farmerId,
          farmerId,
          farmer_id: farmerId,
          profileId:
            clean(farmer?.profile_id || farmer?.profileId) || null,
          profile_id:
            clean(farmer?.profile_id || farmer?.profileId) || null,
          accountId:
            clean(farmer?.account_id || farmer?.accountId) || null,
          account_id:
            clean(farmer?.account_id || farmer?.accountId) || null,
          authUserId: session.user.id,
          auth_user_id: session.user.id,
          email: normalize(email || farmer?.email || session.user.email),
          farmer_email: normalize(
            email || farmer?.email || session.user.email
          ),
          stripeCustomerId: stripeCustomerId || null,
          stripe_customer_id: stripeCustomerId || null,
          stripeSubscriptionId: stripeSubscriptionId || null,
          stripe_subscription_id: stripeSubscriptionId || null,
          stripeAccountId: stripeAccountId || null,
          stripe_account_id: stripeAccountId || null,
          deleteStripeCustomer: true,
          delete_stripe_customer: true,
          cancelStripeSubscription: true,
          cancel_stripe_subscription: true,
          deleteStripeConnectAccount: true,
          delete_stripe_connect_account: true,
          deleteSupabaseAccount: true,
          delete_supabase_account: true,
        }),
      });
      const data = await parseApiResponse(response);
      if (!response.ok || data?.success === false) {
        throw new Error(
          data?.error ||
            data?.message ||
            "Farm2Home could not permanently delete the farmer account."
        );
      }
      try {
        await supabase.auth.signOut();
      } catch {
        // The backend may already have deleted the Supabase auth user.
      }
      await AsyncStorage.multiRemove([
        "currentFarmer",
        "farm2homeCurrentFarmer",
        "farm2homeFarmerSession",
        "currentUser",
        "userRole",
        "currentUserRole",
        "lastLoginRole",
        "pendingFarmer",
        "pendingFarmerSubscription",
        "farmerSubscriptionStatus",
        "farmerMembershipStatus",
        "farmerStripeCustomerId",
        "farmerStripeSubscriptionId",
        "farmerStripeAccountId",
      ]);
      // Best-effort removal from any locally cached farmer collection.
      try {
        const savedFarmers = await AsyncStorage.getItem("farm2homeFarmers");
        const parsedFarmers = savedFarmers ? JSON.parse(savedFarmers) : [];
        if (Array.isArray(parsedFarmers)) {
          const currentFarmerId = clean(farmerId);
          const currentEmail = normalize(email || farmer?.email);
          const remainingFarmers = parsedFarmers.filter((item: any) => {
            const itemId = clean(
              item?.id || item?.farmer_id || item?.farmerId
            );
            const itemEmail = normalize(item?.email);
            const sameId =
              Boolean(currentFarmerId) && itemId === currentFarmerId;
            const sameEmail =
              Boolean(currentEmail) && itemEmail === currentEmail;
            return !sameId && !sameEmail;
          });
          if (remainingFarmers.length > 0) {
            await AsyncStorage.setItem(
              "farm2homeFarmers",
              JSON.stringify(remainingFarmers)
            );
          } else {
            await AsyncStorage.removeItem("farm2homeFarmers");
          }
        }
      } catch (localError) {
        console.log("Local farmer cache cleanup skipped:", localError);
      }
      Alert.alert(
        "Account Deleted",
        "Your Farm2Home farmer account has been permanently deleted.",
        [
          {
            text: "OK",
            onPress: () => router.replace("/" as any),
          },
        ]
      );
    } catch (error: any) {
      console.log("deleteFarmerAccount error:", error);
      Alert.alert(
        "Delete Account Error",
        error?.message ||
          "Farm2Home could not permanently delete your account. Your local login has not been removed. Please try again."
      );
    } finally {
      setDeleteLoading(false);
    }
  }
  function goTo(pathname: string, params?: Record<string, string>) {
    router.push(params ? ({ pathname, params } as any) : (pathname as any));
  }
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.centerText}>Loading farmer profile...</Text>
      </View>
    );
  }
  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => goTo("/farmer/dashboard")}>
            <Ionicons name="arrow-back-outline" size={22} color={COLORS.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>Farm2Home Market</Text>
            <Text style={styles.title}>Farmer Profile</Text>
            <Text style={styles.subtitle}>
              Manage store profile, fulfillment, drivers, and operations.
            </Text>
          </View>
        </View>
        <View style={styles.heroCard}>
          <View style={styles.farmInitialBox}>
            <Text style={styles.farmInitial}>
              {(farmName || "F").slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroBadge}>Farmer Operations Center</Text>
            <Text style={styles.heroTitle}>{farmName || "Farm2Home Farm"}</Text>
            <Text style={styles.heroSub}>{email || "No email saved"}</Text>
            <Text style={styles.heroMeta}>{drivers.length} internal driver(s)</Text>
          </View>
        </View>
        <View style={styles.flowCard}>
          <Text style={styles.flowTitle}>Profile Setup Flow</Text>
          <FlowStep number="1" text="Save business information customers can trust" />
          <FlowStep number="2" text="Set pickup, delivery radius, and delivery fees" />
          <FlowStep number="3" text="Add internal drivers for local fulfillment" />
          <FlowStep number="4" text="Start selling for $0; paid membership begins after your first completed sale" />
        </View>
        <View style={styles.readinessCard}>
          <View style={styles.readinessHeader}>
            <Text style={styles.readinessTitle}>Market Readiness</Text>
            <Text style={styles.readinessPercent}>{readiness.percent}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${readiness.percent}%` }]} />
          </View>
          <Text style={styles.readinessText}>
            {readiness.complete}/{readiness.total} required profile items complete.
          </Text>
        </View>
        <View style={styles.statsRow}>
          <StatCard label="Pickup" value={pickupEnabled ? "On" : "Off"} icon="bag-handle-outline" />
          <StatCard label="Delivery" value={deliveryEnabled ? "On" : "Off"} icon="car-outline" />
          <StatCard label="Driver Board" value={postToFarm2Driver ? "Auto" : "Manual"} icon="trail-sign-outline" />
        </View>
        <View style={styles.card}>
          <SectionHeader
            step="Membership"
            title="First Sale Membership"
            subtitle="Start for $0. Your paid farmer membership begins only after your first successfully completed sale."
            icon="card-outline"
          />
          <View style={styles.membershipStatusBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.membershipLabel}>Membership Status</Text>
              <Text style={styles.membershipValue}>
                {getFarmerMembershipDisplay(farmer)}
              </Text>
            </View>
            <Ionicons
              name={
                cancellationScheduled(farmer)
                  ? "time-outline"
                  : hasPaidFarmerSubscription(farmer)
                    ? "checkmark-circle-outline"
                    : hasCompletedFirstSale(farmer)
                      ? "card-outline"
                      : "leaf-outline"
              }
              size={26}
              color={
                cancellationScheduled(farmer)
                  ? "#B45309"
                  : hasPaidFarmerSubscription(farmer)
                    ? COLORS.primary
                    : hasCompletedFirstSale(farmer)
                      ? "#B45309"
                      : COLORS.primary
              }
            />
          </View>
          <View style={styles.membershipInfoRow}>
            <Text style={styles.membershipInfoLabel}>Account ID</Text>
            <Text style={styles.membershipInfoValue} numberOfLines={1}>
              {getAccountId(farmer)}
            </Text>
          </View>
          <View style={styles.membershipInfoRow}>
            <Text style={styles.membershipInfoLabel}>First Sale</Text>
            <Text style={styles.membershipInfoValue}>
              {hasCompletedFirstSale(farmer)
                ? getFirstSaleDate(farmer)
                  ? new Date(getFirstSaleDate(farmer)).toLocaleDateString()
                  : "Completed"
                : "Not yet completed"}
            </Text>
          </View>
          <View style={styles.membershipInfoRow}>
            <Text style={styles.membershipInfoLabel}>Monthly Charge Before First Sale</Text>
            <Text style={styles.membershipInfoValue}>$0.00</Text>
          </View>
          {hasPaidFarmerSubscription(farmer) ? (
            <>
              <View style={styles.membershipInfoRow}>
                <Text style={styles.membershipInfoLabel}>Subscription ID</Text>
                <Text style={styles.membershipInfoValue} numberOfLines={1}>
                  {getStripeSubscriptionId(farmer)}
                </Text>
              </View>
              <View style={styles.membershipInfoRow}>
                <Text style={styles.membershipInfoLabel}>
                  {cancellationScheduled(farmer) ? "Access Until" : "Current Period End"}
                </Text>
                <Text style={styles.membershipInfoValue}>
                  {getCurrentPeriodEnd(farmer)
                    ? new Date(getCurrentPeriodEnd(farmer)).toLocaleDateString()
                    : "Not listed"}
                </Text>
              </View>
              <Pressable
                style={[
                  styles.cancelSubscriptionButton,
                  (cancelLoading || cancellationScheduled(farmer)) && styles.disabled,
                ]}
                onPress={cancelSubscription}
                disabled={cancelLoading || cancellationScheduled(farmer)}
              >
                {cancelLoading ? (
                  <ActivityIndicator color={COLORS.danger} />
                ) : (
                  <>
                    <Ionicons
                      name={cancellationScheduled(farmer) ? "time-outline" : "close-circle-outline"}
                      size={19}
                      color={COLORS.danger}
                    />
                    <Text style={styles.cancelSubscriptionText}>
                      {cancellationScheduled(farmer)
                        ? "Subscription Cancellation Scheduled"
                        : "Cancel Subscription"}
                    </Text>
                  </>
                )}
              </Pressable>
              <Text style={styles.cancelSubscriptionNote}>
                {cancellationScheduled(farmer)
                  ? "Your farmer membership remains active through the current paid billing period and will not renew."
                  : "Canceling stops automatic renewal at the end of the current billing period."}
              </Text>
            </>
          ) : hasCompletedFirstSale(farmer) ? (
            <View style={styles.firstSaleNotice}>
              <Ionicons name="checkmark-circle-outline" size={22} color="#B45309" />
              <Text style={styles.firstSaleNoticeText}>
                Your first sale has been completed. Your farmer membership is now ready for paid-plan activation. Stripe subscription billing should begin only from the post-sale activation flow.
              </Text>
            </View>
          ) : (
            <View style={styles.freeUntilSaleNotice}>
              <Ionicons name="leaf-outline" size={22} color={COLORS.primaryDark} />
              <Text style={styles.freeUntilSaleNoticeText}>
                Start selling for free. You can build your store, list products, and receive orders with no upfront monthly membership charge. Your paid farmer membership begins only after your first successfully completed sale.
              </Text>
            </View>
          )}
        </View>
        <MarketPanel />
        <View style={styles.card}>
          <SectionHeader
            step="Step 1"
            title="Business Information"
            subtitle="This information appears across the farmer market."
            icon="storefront-outline"
          />
          <Field label="Farm / Business Name" value={farmName} onChangeText={setFarmName} icon="leaf-outline" />
          <Field label="Owner Name" value={ownerName} onChangeText={setOwnerName} icon="person-outline" />
          <Field
            label="Email"
            value={email}
            onChangeText={(value) => setEmail(value.toLowerCase())}
            icon="mail-outline"
            keyboardType="email-address"
          />
          <Field label="Phone" value={phone} onChangeText={setPhone} icon="call-outline" keyboardType="phone-pad" />
        </View>
        <View style={styles.card}>
          <SectionHeader
            step="Step 2"
            title="Fulfillment Settings"
            subtitle="Control how customers receive products and bundles."
            icon="car-outline"
          />
          <SettingRow
            title="Customer Pickup"
            subtitle="Allow customers to pick up orders from the farm."
            value={pickupEnabled}
            onValueChange={setPickupEnabled}
            icon="bag-handle-outline"
          />
          <SettingRow
            title="Farm Delivery"
            subtitle="Allow this farm to offer local delivery."
            value={deliveryEnabled}
            onValueChange={setDeliveryEnabled}
            icon="bicycle-outline"
          />
          <View style={styles.rateRow}>
            <View style={styles.rateField}>
              <Field
                label="Radius Miles"
                value={deliveryRadius}
                onChangeText={setDeliveryRadius}
                icon="navigate-outline"
                keyboardType="numeric"
              />
            </View>
            <View style={styles.rateField}>
              <Field
                label="Cost / Mile"
                value={costPerMile}
                onChangeText={setCostPerMile}
                icon="cash-outline"
                keyboardType="numeric"
              />
            </View>
          </View>
          <Field
            label="Minimum Delivery Fee"
            value={minimumDeliveryFee}
            onChangeText={setMinimumDeliveryFee}
            icon="wallet-outline"
            keyboardType="numeric"
          />
        </View>
        <View style={styles.card}>
          <SectionHeader
            step="Step 3"
            title="Delivery Automation"
            subtitle="Choose how farm orders become delivery or freight jobs."
            icon="git-branch-outline"
          />
          <SettingRow
            title="Use Internal Drivers First"
            subtitle="Assign orders to farm drivers before posting to Farm2Driver."
            value={internalDriversEnabled}
            onValueChange={setInternalDriversEnabled}
            icon="people-outline"
          />
          <SettingRow
            title="Post to Farm2Driver if No Driver"
            subtitle="Automatically post open delivery orders to the driver board."
            value={postToFarm2Driver}
            onValueChange={setPostToFarm2Driver}
            icon="trail-sign-outline"
          />
          <SettingRow
            title="Auto Freight for Hay"
            subtitle="Hay and bale orders can automatically create freight loads."
            value={autoFreightHay}
            onValueChange={setAutoFreightHay}
            icon="cube-outline"
          />
          <SettingRow
            title="Auto Freight for Livestock"
            subtitle="Livestock orders can automatically create freight loads."
            value={autoFreightLivestock}
            onValueChange={setAutoFreightLivestock}
            icon="paw-outline"
          />
        </View>
        <View style={styles.card}>
          <SectionHeader
            step="Step 4"
            title="Internal Drivers"
            subtitle="Add trusted drivers who can deliver local farm orders."
            icon="people-outline"
          />
          <Field label="Driver Name" value={driverName} onChangeText={setDriverName} icon="person-add-outline" />
          <Field
            label="Driver Email"
            value={driverEmail}
            onChangeText={(value) => setDriverEmail(value.toLowerCase())}
            icon="mail-outline"
            keyboardType="email-address"
          />
          <Field label="Driver Phone" value={driverPhone} onChangeText={setDriverPhone} icon="call-outline" keyboardType="phone-pad" />
          <Pressable style={styles.secondaryAction} onPress={addInternalDriver}>
            <Ionicons name="person-add-outline" size={18} color={COLORS.white} />
            <Text style={styles.secondaryActionText}>Add Internal Driver</Text>
          </Pressable>
          {drivers.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEmoji}>🚚</Text>
              <Text style={styles.emptyTitle}>No internal drivers yet</Text>
              <Text style={styles.emptyText}>
                Add drivers here or use Farm2Driver for open delivery jobs.
              </Text>
            </View>
          ) : (
            drivers.map((driver) => (
              <View key={driver.id} style={styles.driverRow}>
                <View style={styles.driverInitialBox}>
                  <Text style={styles.driverInitial}>
                    {String(driver.driver_name || "D").slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.driverName}>{driver.driver_name || "Farm Driver"}</Text>
                  <Text style={styles.driverMeta}>
                    {driver.driver_email || "No email"} · {driver.driver_phone || "No phone"}
                  </Text>
                </View>
                <Pressable style={styles.removeButton} onPress={() => removeDriver(driver.id)}>
                  <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                </Pressable>
              </View>
            ))
          )}
        </View>
        <View style={styles.card}>
          <SectionHeader
            step="Step 5"
            title="Operations Center"
            subtitle="Jump into the farmer tools that run your market."
            icon="grid-outline"
          />
          <RouteButton title="Farmer Orders" icon="receipt-outline" onPress={() => goTo("/farmer/orders")} />
          <RouteButton title="Delivery Orders" icon="cube-outline" onPress={() => goTo("/farmer/delivery-orders")} />
          <RouteButton title="Assigned Drivers" icon="car-outline" onPress={() => goTo("/farmer/assigned-drivers")} />
          <RouteButton title="Inventory Management" icon="archive-outline" onPress={() => goTo("/farmer/inventory-management")} />
          <RouteButton title="Farm Bundles" icon="basket-outline" onPress={() => goTo("/farmer/farm-bundles")} />
          <RouteButton title="Post Load" icon="trail-sign-outline" onPress={() => goTo("/farmer/post-load")} />
          <RouteButton title="Farmer Driver Chat" icon="chatbox-outline" onPress={() => goTo("/farmer/driver-chat", { farmerId })} />
          <RouteButton title="Customer / Driver Chat" icon="chatbubbles-outline" onPress={() => goTo("/farmer/customer-driver-chat", { farmerId })} />
        </View>
        <View style={styles.card}>
          <SectionHeader
            step="Account"
            title="Privacy & Account"
            subtitle="Manage your Farm2Home farmer account and permanent account deletion."
            icon="shield-checkmark-outline"
          />
          <View style={styles.deleteWarningBox}>
            <Ionicons
              name="warning-outline"
              size={22}
              color={COLORS.danger}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.deleteWarningTitle}>
                Permanent Account Deletion
              </Text>
              <Text style={styles.deleteWarningText}>
                Deleting your farmer account is permanent. Your Farm2Home
                account, Supabase authentication/profile records, and connected
                Stripe billing records will be submitted for deletion.
              </Text>
            </View>
          </View>
          <Pressable
            style={[
              styles.deleteAccountButton,
              deleteLoading && styles.disabled,
            ]}
            onPress={() => router.push("/delete-account" as any)}
            disabled={deleteLoading}
          >
            {deleteLoading ? (
              <ActivityIndicator color={COLORS.danger} />
            ) : (
              <Ionicons
                name="trash-outline"
                size={19}
                color={COLORS.danger}
              />
            )}
            <Text style={styles.deleteAccountText}>
              {deleteLoading
                ? "Deleting Account..."
                : "Permanently Delete Account"}
            </Text>
          </Pressable>
          <Text style={styles.deleteAccountNote}>
            This action cannot be undone. You will be signed out after the
            server confirms deletion.
          </Text>
        </View>
        <Pressable
          style={[styles.saveButton, saving && styles.disabled]}
          onPress={saveProfile}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <>
              <Ionicons name="save-outline" size={18} color={COLORS.white} />
              <Text style={styles.saveButtonText}>Save Profile & Operations</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
}
function SectionHeader({
  step,
  title,
  subtitle,
  icon,
}: {
  step: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionIcon}>
        <Ionicons name={icon} size={21} color={COLORS.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.stepText}>{step}</Text>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSub}>{subtitle}</Text>
      </View>
    </View>
  );
}
function FlowStep({ number, text }: { number: string; text: string }) {
  return (
    <View style={styles.flowStep}>
      <Text style={styles.flowNumber}>{number}</Text>
      <Text style={styles.flowText}>{text}</Text>
    </View>
  );
}
function Field({
  label,
  value,
  onChangeText,
  icon,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  icon: keyof typeof Ionicons.glyphMap;
  keyboardType?: any;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputShell}>
        <Ionicons name={icon} size={18} color={COLORS.muted} />
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          autoCapitalize={keyboardType === "email-address" ? "none" : "words"}
          autoCorrect={false}
          placeholder={label}
          placeholderTextColor="#94A3B8"
        />
      </View>
    </View>
  );
}
function SettingRow({
  title,
  subtitle,
  value,
  onValueChange,
  icon,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingIcon}>
        <Ionicons name={icon} size={20} color={COLORS.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSub}>{subtitle}</Text>
      </View>
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );
}
function RouteButton({
  title,
  icon,
  onPress,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.routeButton, pressed && styles.pressed]}
      onPress={onPress}
    >
      <View style={styles.routeIcon}>
        <Ionicons name={icon} size={18} color={COLORS.primaryDark} />
      </View>
      <Text style={styles.routeButtonText}>{title}</Text>
      <Ionicons name="chevron-forward-outline" size={18} color={COLORS.muted} />
    </Pressable>
  );
}
function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={18} color={COLORS.primaryDark} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 90 },
  center: {
    flex: 1,
    backgroundColor: COLORS.bg,
    justifyContent: "center",
    alignItems: "center",
  },
  centerText: { marginTop: 10, color: COLORS.primary, fontWeight: "800" },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 14,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    color: COLORS.primary,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    fontSize: 12,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "900",
    marginTop: 2,
  },
  subtitle: {
    color: COLORS.muted,
    fontWeight: "700",
    lineHeight: 19,
    marginTop: 4,
  },
  heroCard: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 28,
    padding: 18,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  farmInitialBox: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  farmInitial: { color: COLORS.white, fontWeight: "900", fontSize: 26 },
  heroBadge: {
    color: "#BBF7D0",
    fontWeight: "900",
    textTransform: "uppercase",
    fontSize: 11,
  },
  heroTitle: {
    color: COLORS.white,
    fontWeight: "900",
    fontSize: 22,
    marginTop: 4,
  },
  heroSub: { color: "#EAF7E6", fontWeight: "700", marginTop: 4 },
  heroMeta: {
    color: "#BBF7D0",
    fontWeight: "900",
    marginTop: 6,
    fontSize: 12,
  },
  flowCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  flowTitle: { color: COLORS.text, fontWeight: "900", fontSize: 19 },
  flowStep: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    marginTop: 10,
  },
  flowNumber: {
    width: 30,
    height: 30,
    borderRadius: 12,
    backgroundColor: COLORS.soft,
    color: COLORS.primaryDark,
    textAlign: "center",
    textAlignVertical: "center",
    fontWeight: "900",
    overflow: "hidden",
  },
  flowText: {
    flex: 1,
    color: COLORS.text,
    fontWeight: "800",
    lineHeight: 19,
  },
  readinessCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  readinessHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  readinessTitle: { color: COLORS.text, fontWeight: "900", fontSize: 16 },
  readinessPercent: { color: COLORS.primaryDark, fontWeight: "900" },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: COLORS.soft,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: COLORS.primary,
    borderRadius: 999,
  },
  readinessText: {
    color: COLORS.muted,
    fontWeight: "700",
    marginTop: 9,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 13,
  },
  statValue: {
    color: COLORS.primaryDark,
    fontWeight: "900",
    fontSize: 15,
    marginTop: 7,
  },
  statLabel: {
    color: COLORS.muted,
    fontWeight: "800",
    marginTop: 3,
    fontSize: 11,
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 24,
    padding: 16,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 14,
  },
  sectionIcon: {
    width: 43,
    height: 43,
    borderRadius: 16,
    backgroundColor: COLORS.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: {
    color: COLORS.primary,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    fontSize: 12,
    marginBottom: 3,
  },
  sectionTitle: { color: COLORS.text, fontSize: 20, fontWeight: "900" },
  sectionSub: {
    color: COLORS.muted,
    fontWeight: "700",
    lineHeight: 19,
    marginTop: 3,
  },
  fieldWrap: { marginBottom: 12 },
  label: {
    color: COLORS.text,
    fontWeight: "900",
    fontSize: 13,
    marginBottom: 7,
  },
  inputShell: {
    backgroundColor: COLORS.soft,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 17,
    minHeight: 54,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  input: {
    flex: 1,
    minHeight: 52,
    color: COLORS.text,
    fontWeight: "800",
  },
  settingRow: {
    backgroundColor: COLORS.soft,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 13,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  settingIcon: {
    width: 40,
    height: 40,
    borderRadius: 15,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
  },
  settingTitle: { color: COLORS.text, fontWeight: "900", fontSize: 14 },
  settingSub: {
    color: COLORS.muted,
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  rateRow: { flexDirection: "row", gap: 10 },
  rateField: { flex: 1 },
  secondaryAction: {
    backgroundColor: COLORS.primary,
    borderRadius: 17,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
    marginBottom: 12,
  },
  secondaryActionText: { color: COLORS.white, fontWeight: "900" },
  emptyBox: {
    backgroundColor: COLORS.soft,
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyEmoji: { fontSize: 36 },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: "900",
    fontSize: 16,
    marginTop: 7,
  },
  emptyText: {
    color: COLORS.muted,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 20,
    marginTop: 5,
  },
  driverRow: {
    backgroundColor: COLORS.soft,
    borderRadius: 18,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  driverInitialBox: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: COLORS.primaryDark,
    alignItems: "center",
    justifyContent: "center",
  },
  driverInitial: { color: COLORS.white, fontWeight: "900", fontSize: 18 },
  driverName: { color: COLORS.text, fontWeight: "900" },
  driverMeta: {
    color: COLORS.muted,
    fontWeight: "700",
    fontSize: 12,
    marginTop: 3,
  },
  removeButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: COLORS.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  routeButton: {
    backgroundColor: COLORS.soft,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 17,
    padding: 13,
    marginBottom: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  routeIcon: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
  },
  routeButtonText: { flex: 1, color: COLORS.text, fontWeight: "900" },
  freeUntilSaleNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.soft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  freeUntilSaleNoticeText: {
    flex: 1,
    color: COLORS.primaryDark,
    fontWeight: "800",
    lineHeight: 20,
    fontSize: 12,
  },
  firstSaleNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.orangeSoft,
    borderWidth: 1,
    borderColor: "#F5D9A8",
  },
  firstSaleNoticeText: {
    flex: 1,
    color: "#92400E",
    fontWeight: "800",
    lineHeight: 20,
    fontSize: 12,
  },
  membershipStatusBox: {
    backgroundColor: COLORS.soft,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
  },
  membershipLabel: {
    color: COLORS.muted,
    fontWeight: "900",
    fontSize: 11,
    textTransform: "uppercase",
  },
  membershipValue: {
    color: COLORS.text,
    fontWeight: "900",
    fontSize: 16,
    marginTop: 4,
  },
  membershipInfoRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 11,
  },
  membershipInfoLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  membershipInfoValue: {
    color: COLORS.text,
    fontWeight: "800",
    marginTop: 3,
  },
  cancelSubscriptionButton: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 17,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  cancelSubscriptionText: {
    color: COLORS.danger,
    fontWeight: "900",
    fontSize: 15,
  },
  cancelSubscriptionNote: {
    color: COLORS.muted,
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  deleteWarningBox: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    marginBottom: 12,
  },
  deleteWarningTitle: {
    color: COLORS.danger,
    fontWeight: "900",
    fontSize: 15,
  },
  deleteWarningText: {
    color: COLORS.text,
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  deleteAccountButton: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 17,
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  deleteAccountText: {
    color: COLORS.danger,
    fontWeight: "900",
    fontSize: 15,
  },
  deleteAccountNote: {
    color: COLORS.muted,
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 18,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
    flexDirection: "row",
    gap: 8,
  },
  saveButtonText: { color: COLORS.white, fontWeight: "900", fontSize: 15 },
  marketHeading: { color: COLORS.primaryDark, fontWeight: "900", fontSize: 17, marginTop: 20, marginBottom: 9 },
  marketHint: { color: COLORS.muted, fontSize: 12, lineHeight: 19, marginBottom: 9, fontWeight: "600" },
  marketError: { color: COLORS.danger, fontSize: 12, lineHeight: 18, marginTop: 10 },
  marketItem: { backgroundColor: COLORS.soft, borderWidth: 1, borderColor: COLORS.border, padding: 12, borderRadius: 14, marginBottom: 10 },
  marketItemTitle: { color: COLORS.text, fontSize: 15, fontWeight: "900", marginBottom: 4 },
  marketActionRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  marketAccept: { backgroundColor: COLORS.primary, padding: 11, borderRadius: 10, flex: 1, alignItems: "center" },
  marketDecline: { backgroundColor: COLORS.danger, padding: 11, borderRadius: 10, flex: 1, alignItems: "center" },
  marketActionText: { color: COLORS.white, fontWeight: "800", fontSize: 12 },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.75 },
});

export function MarketPanel({ managerOnly = false }) {
  const [notice, setNotice] = useState<{title: string; message?: string} | null>(null);
  function marketNotice(title: string, message?: string) {
    if (Platform.OS === "web") setNotice({title, message});
    else Alert.alert(title, message);
  }
  function membershipLabel(member: any) {
    return member.status === "declined" && member.agreement_accepted_at ? "left" : member.status;
  }
  // Farmers Market Manager: independent from Farm2Home farmer subscription billing.
  const [marketPanelOpen, setMarketPanelOpen] = useState(managerOnly);
  const [draftId,setDraftId] = useState<string | null>(null);
  const [inbox, setInbox] = useState<any[]>([]);
  const [listing, setListing] = useState("");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0,7));
  const [leaving, setLeaving] = useState("");
  useEffect(() => { if (managerOnly) void refreshMarketManager(); }, [managerOnly]);
  const [marketName, setMarketName] = useState("");
  const [marketDescription, setMarketDescription] = useState("");
  const [marketAddress, setMarketAddress] = useState("");
  const [marketCity, setMarketCity] = useState("");
  const [marketState, setMarketState] = useState("");
  const [marketZip, setMarketZip] = useState("");
  const [marketFee, setMarketFee] = useState("0");
  const [marketCapacity, setMarketCapacity] = useState("250");
  const [marketSaving, setMarketSaving] = useState(false);
  const [marketLoading, setMarketLoading] = useState(false);
  const [myMarkets, setMyMarkets] = useState<any[]>([]);
  const [farmSearch, setFarmSearch] = useState("");
  const [farmResults, setFarmResults] = useState<any[]>([]);
  const [offerFee, setOfferFee] = useState("");
  const [marketInvitations, setMarketInvitations] = useState<any[]>([]);
  const [marketMessage, setMarketMessage] = useState("");
  const [approvedMarkets, setApprovedMarkets] = useState<any[]>([]);
  const [chosenMarketId, setChosenMarketId] = useState("");
  const [joinLoading, setJoinLoading] = useState(false);
  const [billingMarketId, setBillingMarketId] = useState("");
  const [billingMembers, setBillingMembers] = useState<any[]>([]);
  const [billingMemberId, setBillingMemberId] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("50.00");
  const [invoiceDescription, setInvoiceDescription] = useState("Monthly vendor fee");
  const [invoiceDueDate, setInvoiceDueDate] = useState("");
  const [invoiceSaving, setInvoiceSaving] = useState(false);
  const [draftInvoices, setDraftInvoices] = useState<any[]>([]);
  async function marketRequest(path: string, method = "GET", payload?: Record<string, unknown>) {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session?.access_token) {
      throw new Error("Please sign in to your farmer account with Supabase Auth to use market management.");
    }
    const response = await fetch(`${API_BASE_URL}/vendor-manager${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const data = await parseApiResponse(response);
    if (!response.ok || data?.success === false) {
      throw new Error(data?.error || data?.message || `Market request failed (${response.status}).`);
    }
    return data;
  }

  function rowsFromMarketResponse(data: any, keys: string[]) {
    if (Array.isArray(data)) return data;
    for (const key of keys) {
      if (Array.isArray(data?.[key])) return data[key];
      if (Array.isArray(data?.data?.[key])) return data.data[key];
    }
    return Array.isArray(data?.data) ? data.data : [];
  }

  async function refreshMarketManager() {
    try {
      setMarketLoading(true);
      setMarketMessage("");
      const [marketsResult, invitationsResult, directoryResult, inboxResult] = await Promise.allSettled([
        marketRequest("/markets"),
        managerOnly ? Promise.resolve({}) : marketRequest("/farmer/invitations"),
        marketRequest("/directory"),
        managerOnly ? Promise.resolve({}) : marketRequest("/farmer/invoices"),
      ]);
      setInbox(inboxResult.status === "fulfilled" ? inboxResult.value.invoices || [] : []);
      if (marketsResult.status === "fulfilled") {
        setMyMarkets(rowsFromMarketResponse(marketsResult.value, ["markets", "farmers_markets"]));
      }
      if (invitationsResult.status === "fulfilled") {
        setMarketInvitations(rowsFromMarketResponse(invitationsResult.value, ["invitations", "memberships"]));
      }
      if (directoryResult.status === "fulfilled") {
        setApprovedMarkets(rowsFromMarketResponse(directoryResult.value, ["markets"]));
      }
      const failures = [marketsResult, invitationsResult, directoryResult, inboxResult]
        .filter((item): item is PromiseRejectedResult => item.status === "rejected")
        .map((item) => item.reason?.message || "Request failed");
      if (failures.length) setMarketMessage(failures.join(" | "));
    } finally {
      setMarketLoading(false);
    }
  }

  async function registerMarket() {
    if (marketSaving) return;
    if (!marketName.trim() || !marketAddress.trim() || !marketCity.trim() || !marketState.trim() || !marketZip.trim()) {
      marketNotice("Missing Information", "Enter the market name and complete location.");
      return;
    }
    const fee = Number(marketFee);
    const capacity = Number(marketCapacity);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(capacity) || capacity < 1 || capacity > 250) {
      marketNotice("Invalid Settings", "Enter a nonnegative monthly fee and capacity between 1 and 250.");
      return;
    }
    try {
      setMarketSaving(true);
      await marketRequest("/markets", "POST", {
        name: marketName.trim(),
        description: marketDescription.trim(),
        address: marketAddress.trim(),
        city: marketCity.trim(),
        state: marketState.trim(),
        zip_code: marketZip.trim(),
        standard_monthly_fee: fee,
        vendor_capacity: capacity,
      });
      marketNotice("Registration Submitted", "Your farmers market registration was submitted for Farm2Home administrator review. No market fees have been charged.");
      setMarketName("");
      setMarketDescription("");
      setMarketAddress("");
      setMarketCity("");
      setMarketState("");
      setMarketZip("");
      await refreshMarketManager();
    } catch (error: any) {
      marketNotice("Market Registration", error?.message || "Unable to register market.");
    } finally {
      setMarketSaving(false);
    }
  }

  async function respondToMarketInvitation(membershipId: string, accept: boolean, offeredFeeCents?: number) {
    if (!membershipId) return;
    try {
      await marketRequest(`/farmer/invitations/${encodeURIComponent(membershipId)}/respond`, "POST", {
        decision: accept ? "accept" : "decline",
        agreement_accepted: accept, offered_fee_cents: offeredFeeCents,
      });
      marketNotice("Invitation Updated", accept
        ? "Your invitation response was submitted. This does not authorize a recurring charge."
        : "You declined this market invitation.");
      await refreshMarketManager();
    } catch (error: any) {
      marketNotice("Invitation Error", error?.message || "Unable to update invitation.");
    }
  }


  async function requestToJoinMarket() {
    if (!chosenMarketId || joinLoading) return;
    try {
      setJoinLoading(true);
      await marketRequest(`/farmer/join/${encodeURIComponent(chosenMarketId)}`, "POST", {});
      marketNotice("Request Submitted", "Your request was recorded for market manager review. No charges have been authorized.");
      setChosenMarketId("");
      await refreshMarketManager();
    } catch (e: any) { marketNotice("Join Market", e?.message || "Unable to request membership."); }
    finally { setJoinLoading(false); }
  }

  async function loadMarketBilling(marketId: string) {
    setDraftId(null);
    setBillingMarketId(marketId);
    setListing(myMarkets.find(m => m.id === marketId)?.description || "");
    setFarmResults([]);
    setBillingMemberId("");
    setBillingMembers([]);
    setDraftInvoices([]);
    if (!marketId) return;
    try {
      const [members, invoices] = await Promise.all([
        marketRequest(`/markets/${encodeURIComponent(marketId)}/memberships`),
        marketRequest(`/markets/${encodeURIComponent(marketId)}/invoices`)
      ]);
      setBillingMembers(rowsFromMarketResponse(members, ["memberships"]));
      setDraftInvoices(rowsFromMarketResponse(invoices, ["invoices"]));
    } catch (e: any) { marketNotice("Market Billing", e?.message || "Unable to load billing."); }
  }

  async function respondToJoinRequest(membershipId: string, approve: boolean) {
    if (!billingMarketId) return;
    try {
      await marketRequest(`/markets/${encodeURIComponent(billingMarketId)}/requests/${encodeURIComponent(membershipId)}/respond`, "POST", { decision: approve ? "approve" : "decline" });
      await loadMarketBilling(billingMarketId);
      marketNotice("Request Updated", approve ? "Invitation sent for farmer fee acceptance. No billing started." : "Request declined.");
    } catch (e: any) { marketNotice("Request Error", e?.message || "Unable to update request."); }
  }

  async function submitInvoice(send: boolean) {
    if (!billingMarketId || !billingMemberId || invoiceSaving) return;
    try {
      setInvoiceSaving(true);
      const result = await marketRequest(`/markets/${encodeURIComponent(billingMarketId)}/invoices`, "POST", {
        draft_id: draftId, membership_id: billingMemberId, amount: invoiceAmount, send, service_month: month,
        description: invoiceDescription, due_date: invoiceDueDate
      });
      marketNotice(send ? "Invoice sent" : "Invoice draft saved", result?.notice || "Draft created. No payment request sent.");
      await loadMarketBilling(billingMarketId);
    } catch (e: any) { marketNotice("Invoice Error", e?.message || "Unable to submit invoice."); }
    finally { setInvoiceSaving(false); }
  }
  return (
        <View style={styles.card}>
          {notice && <Modal transparent visible onRequestClose={() => setNotice(null)}>
            <View style={{flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", padding: 20}}>
              <View style={[styles.card, {width: "100%", maxWidth: 440}]} accessibilityRole="alert">
                <Text style={styles.marketItemTitle}>{notice.title}</Text>
                {!!notice.message && <Text style={styles.marketHint}>{notice.message}</Text>}
                <Pressable style={styles.secondaryAction} onPress={() => setNotice(null)}>
                  <Text style={styles.secondaryActionText}>Close notification</Text>
                </Pressable>
              </View>
            </View>
          </Modal>}
          <SectionHeader
            step="Farmers Markets"
            title="Farmers Market & Vendor Manager"
            subtitle="Register a market you manage, review your market invitations, and track memberships. Market fees are separate from your Farm2Home subscription."
            icon="storefront-outline"
          />
          <Pressable style={styles.routeButton} onPress={() => {
            setMarketPanelOpen((open) => !open);
            if (!marketPanelOpen) void refreshMarketManager();
          }}>
            <View style={styles.routeIcon}><Ionicons name="storefront-outline" size={19} color={COLORS.primaryDark} /></View>
            <Text style={styles.routeButtonText}>{marketPanelOpen ? "Hide Market Manager Setup" : "Open Market Manager Setup"}</Text>
            <Ionicons name={marketPanelOpen ? "chevron-up-outline" : "chevron-down-outline"} size={18} color={COLORS.muted} />
          </Pressable>
          {marketPanelOpen && (
            <View>
              <Pressable style={styles.secondaryAction} onPress={refreshMarketManager} disabled={marketLoading}>
                {marketLoading ? <ActivityIndicator color={COLORS.white} /> : <Ionicons name="refresh-outline" size={18} color={COLORS.white} />}
                <Text style={styles.secondaryActionText}>Refresh My Markets & Invitations</Text>
              </Pressable>
              {!!marketMessage && <Text style={styles.marketError}>{marketMessage}</Text>}
              <Text style={styles.marketHeading}>My Managed Markets</Text>
              {myMarkets.length === 0 ? <Text style={styles.marketHint}>No managed markets returned yet. New registrations require administrator approval.</Text> : myMarkets.map((market, index) => (
                <View key={String(market.id || index)} style={styles.marketItem}>
                  <Text style={styles.marketItemTitle}>{market.name || "Farmers Market"}</Text>
                  <Text style={styles.marketHint}>Status: {market.status || "pending"} · Standard fee: ${Number(market.standard_monthly_fee || 0).toFixed(2)}/month</Text>
                </View>
              ))}
              {!managerOnly && <>
              <Text style={styles.marketHeading}>My service invoices</Text>
              {!inbox.length && <Text style={styles.marketHint}>No invoices received.</Text>}
              {inbox.map(inv => <View key={inv.id} style={styles.marketItem}>
                <Text style={styles.marketItemTitle}>{marketInvitations.find(i => i.market_id === inv.market_id)?.market?.name || "Market"} | {inv.service_month?.slice(0,7)}</Text>
                <Text style={styles.marketHint}>{inv.description} | USD {(inv.amount_cents/100).toFixed(2)} | Due {inv.due_date} | {inv.status}</Text>
                <Text selectable style={styles.marketHint}>Invoice #{inv.id}</Text>
              </View>)}
              <Text style={styles.marketHeading}>Market Invitations</Text>
              {marketInvitations.length === 0 ? <Text style={styles.marketHint}>No market invitations returned.</Text> : marketInvitations.map((invitation, index) => {
                const status = String(invitation.status || "invited").toLowerCase();
                const id = String(invitation.id || invitation.membership_id || "");
                const market = invitation.market || invitation.farmers_markets || {};
                const agreed = invitation.agreement_accepted_at && invitation.agreed_fee_cents != null;
                const cents = agreed ? invitation.agreed_fee_cents : invitation.offered_fee_cents;
                const fee = cents == null ? null : Number(cents)/100;
                return (
                  <View key={id || String(index)} style={styles.marketItem}>
                    <Text style={styles.marketItemTitle}>{market.name || invitation.market_name || "Farmers Market"}</Text>
                    <Text style={styles.marketHint}>Status: {membershipLabel(invitation) || status}{fee != null ? ` · ${agreed ? "Agreed fee" : "Proposed fee"}: $${Number(fee).toFixed(2)}/month` : ""}</Text>
                    {status === "active" && <View>
                      <Text style={styles.marketHint}>Leaving removes your listing and prevents new invoices. Existing invoices remain.</Text>
                      <Pressable style={styles.marketDecline} onPress={async () => {
                        if (leaving !== id) return setLeaving(id);
                        try {
                          await marketRequest("/farmer/memberships/" + id + "/leave", "POST", {});
                          setLeaving("");
                          await refreshMarketManager();
                        } catch(e:any) { marketNotice("Leave market", e.message); }
                      }}><Text style={styles.marketActionText}>{leaving === id ? "Confirm departure" : "Leave market"}</Text></Pressable>
                      {leaving === id && <Pressable onPress={() => setLeaving("")}><Text style={styles.marketHeading}>Cancel</Text></Pressable>}
                    </View>}
                    {status === "invited" && <Text style={styles.marketHint}>By selecting Agree to Fee &amp; Sync Farm, I agree to pay the displayed monthly vendor fee by invoice and let this manager list my farm in their online market. No automatic card charge is authorized.</Text>}
                    {status === "invited" && !!id && (
                      <View style={styles.marketActionRow}>
                        <Pressable disabled={fee == null} style={styles.marketAccept} onPress={() => respondToMarketInvitation(id, true, Number(invitation.offered_fee_cents))}><Text style={styles.marketActionText}>Agree to Fee &amp; Sync Farm</Text></Pressable>
                        <Pressable style={styles.marketDecline} onPress={() => respondToMarketInvitation(id, false)}><Text style={styles.marketActionText}>Decline</Text></Pressable>
                      </View>
                    )}
                  </View>
                );
              })}

              <Text style={styles.marketHeading}>Find an Approved Farmers Market</Text>
              <Text style={styles.marketHint}>Select a registered market and request to join. Market manager review is required.</Text>
              {approvedMarkets.length === 0 ? <Text style={styles.marketHint}>No approved markets available yet.</Text> : approvedMarkets.map((m) => (
                <Pressable key={String(m.id)} style={styles.marketItem} onPress={() => setChosenMarketId(String(m.id))}>
                  <Text style={styles.marketItemTitle}>{chosenMarketId === String(m.id) ? "◉ " : "○ "}{m.name}</Text>
                  <Text style={styles.marketHint}>{[m.city,m.state].filter(Boolean).join(", ")} · ${Number(m.standard_monthly_fee || 0).toFixed(2)}/month</Text>
                </Pressable>
              ))}
              <Pressable style={[styles.secondaryAction, (!chosenMarketId || joinLoading) && styles.disabled]} disabled={!chosenMarketId || joinLoading} onPress={requestToJoinMarket}>
                <Text style={styles.secondaryActionText}>{joinLoading ? "Submitting..." : "Request to Join Selected Market"}</Text>
              </Pressable>
              </>}
              <Text style={styles.marketHeading}>Manage an online market</Text>
              <Text style={styles.marketHint}>Choose one of your approved markets, then an active vendor. Invoices arrive in the farmer profile. No automatic charges.</Text>
              {myMarkets.filter((m) => m.status === "approved").map((m) => (
                <Pressable key={String(m.id)} style={styles.marketItem} onPress={() => void loadMarketBilling(String(m.id))}>
                  <Text style={styles.marketItemTitle}>{billingMarketId === String(m.id) ? "◉ " : "○ "}{m.name}</Text>
                </Pressable>
              ))}
              {!!billingMarketId && <>
                <Field label="Public market description and pickup details" value={listing} onChangeText={setListing} icon="storefront-outline" />
                <Pressable style={styles.secondaryAction} onPress={async () => {
                  try {
                    await marketRequest("/markets/" + billingMarketId, "PATCH", {description:listing});
                    await refreshMarketManager();
                    marketNotice("Market listing updated");
                  } catch(e:any) { marketNotice("Market listing",e.message); }
                }}><Text style={styles.secondaryActionText}>Update online listing</Text></Pressable>
                <Text style={styles.marketHeading}>Add Registered Farmer</Text>
                <Field label="Farm name" value={farmSearch} onChangeText={setFarmSearch} icon="search-outline" />
                <Field label="Custom monthly fee (optional)" value={offerFee} onChangeText={setOfferFee} icon="cash-outline" keyboardType="decimal-pad" />
                <Pressable style={styles.secondaryAction} onPress={async () => { try { const r = await marketRequest(`/markets/${billingMarketId}/farmers/search?q=${encodeURIComponent(farmSearch)}`); setFarmResults(r.farmers || []); } catch(e:any) { marketNotice("Search", e.message); } }}><Text style={styles.secondaryActionText}>Search Farmers</Text></Pressable>
                {farmResults.map(f => <View key={String(f.id)} style={styles.marketItem}><Text style={styles.marketItemTitle}>{f.farm_name}</Text><Pressable style={styles.marketAccept} onPress={async () => { try { await marketRequest(`/markets/${billingMarketId}/invitations`, "POST", {farmer_id:f.id, custom_monthly_fee:offerFee.trim() || null}); marketNotice("Invitation sent", "Farmer must accept the fee before joining."); await loadMarketBilling(billingMarketId); } catch(e:any) { marketNotice("Invitation",e.message); } }}><Text style={styles.marketActionText}>Invite Farmer</Text></Pressable></View>)}
                <Text style={styles.marketHeading}>Membership Status</Text>
                {billingMembers.map(m => <Text key={String(m.id)} style={styles.marketHint}>{m.farmers?.farm_name || String(m.farmer_id).slice(0,8)} · {membershipLabel(m)}</Text>)}
                <Text style={styles.marketHeading}>Pending Vendor Join Requests</Text>
                {billingMembers.filter((m) => m.status === "requested").map((m) => (
                  <View key={String(m.id)} style={styles.marketItem}>
                    <Text style={styles.marketItemTitle}>Farmer {m.farmers?.farm_name || String(m.farmer_id).slice(0, 8)}</Text>
                    <View style={styles.marketActionRow}>
                      <Pressable style={styles.marketAccept} onPress={() => void respondToJoinRequest(String(m.id), true)}><Text style={styles.marketActionText}>Approve</Text></Pressable>
                      <Pressable style={styles.marketDecline} onPress={() => void respondToJoinRequest(String(m.id), false)}><Text style={styles.marketActionText}>Decline</Text></Pressable>
                    </View>
                  </View>
                ))}
                <Text style={styles.marketHeading}>Select Active Vendor</Text>
                {billingMembers.filter((m) => m.status === "active" && m.agreement_accepted_at).length === 0 ? <Text style={styles.marketHint}>No active vendors available for invoicing.</Text> : billingMembers.filter((m) => m.status === "active" && m.agreement_accepted_at).map((m) => (
                  <Pressable key={String(m.id)} style={styles.marketItem} onPress={() => { setDraftId(null); setBillingMemberId(String(m.id)); setInvoiceAmount((Number(m.agreed_fee_cents || 0)/100).toFixed(2)); }}>
                    <Text style={styles.marketItemTitle}>{billingMemberId === String(m.id) ? "◉ " : "○ "}Vendor {m.farmers?.farm_name || String(m.farmer_id).slice(0, 8)}</Text>
                    <Text style={styles.marketHint}>Monthly fee: ${(Number(m.agreed_fee_cents || 0)/100).toFixed(2)}</Text>
                  </Pressable>
                ))}
                <Field label="Service month (YYYY-MM)" value={month} onChangeText={setMonth} icon="calendar-outline" />
                <Text style={styles.marketHint}>Choose a month from the agreement start through the current month. One invoice per farm per market each month.</Text>
                <Field label="Invoice Description" value={invoiceDescription} onChangeText={setInvoiceDescription} icon="document-text-outline" />
                <Field label="Due Date (YYYY-MM-DD)" value={invoiceDueDate} onChangeText={setInvoiceDueDate} icon="calendar-outline" />
                <Pressable style={[styles.secondaryAction, (!billingMemberId || invoiceSaving) && styles.disabled]} disabled={!billingMemberId || invoiceSaving} onPress={() => submitInvoice(false)}>
                  <Text style={styles.secondaryActionText}>{invoiceSaving ? "Saving..." : "Save Invoice Draft"}</Text>
                </Pressable>
                <Pressable style={[styles.secondaryAction, (!billingMemberId || invoiceSaving || !Number(invoiceAmount)) && styles.disabled]} disabled={!billingMemberId || invoiceSaving || !Number(invoiceAmount)} onPress={() => submitInvoice(true)}>
                  <Text style={styles.secondaryActionText}>{billingMemberId ? "Send invoice in app | USD " + invoiceAmount : "Select a vendor to invoice"}</Text>
                </Pressable>
                <Text style={styles.marketHeading}>Invoice history</Text>
                {draftInvoices.map(inv => {
                  const vendor = billingMembers.find(m => m.id === inv.membership_id);
                  return <View key={inv.id} style={styles.marketItem}>
                    <Text style={styles.marketItemTitle}>{vendor?.farmers?.farm_name || inv.farmer_id} | {inv.service_month?.slice(0,7)} | {inv.status}</Text>
                    <Text style={styles.marketHint}>{inv.description} | USD {(inv.amount_cents/100).toFixed(2)} | Due {inv.due_date}</Text>
                    {inv.status === "draft" && vendor?.status === "active" && <Pressable style={styles.marketAccept} onPress={() => {
                      setDraftId(inv.id);
                      setBillingMemberId(vendor.id);
                      setInvoiceAmount((vendor.agreed_fee_cents/100).toFixed(2));
                      setInvoiceDescription(inv.description);
                      setInvoiceDueDate(inv.due_date);
                      setMonth(inv.service_month?.slice(0,7) || "");
                    }}><Text style={styles.marketActionText}>{draftId === inv.id ? "Editing above" : "Review and edit draft"}</Text></Pressable>}
                  </View>;
                })}
              </>}
              <Text style={styles.marketHeading}>Register a Farmers Market</Text>
              <Text style={styles.marketHint}>Registration is submitted as pending and requires administrator approval.</Text>
              <Field label="Market Name" value={marketName} onChangeText={setMarketName} icon="storefront-outline" />
              <Field label="Market Description" value={marketDescription} onChangeText={setMarketDescription} icon="document-text-outline" />
              <Field label="Street Address" value={marketAddress} onChangeText={setMarketAddress} icon="location-outline" />
              <Field label="City" value={marketCity} onChangeText={setMarketCity} icon="business-outline" />
              <Field label="State" value={marketState} onChangeText={setMarketState} icon="map-outline" />
              <Field label="ZIP Code" value={marketZip} onChangeText={setMarketZip} icon="pin-outline" />
              <Field label="Standard Monthly Vendor Fee ($)" value={marketFee} onChangeText={setMarketFee} icon="cash-outline" keyboardType="decimal-pad" />
              <Field label="Vendor Capacity (1–250)" value={marketCapacity} onChangeText={setMarketCapacity} icon="people-outline" keyboardType="number-pad" />
              <Pressable style={[styles.secondaryAction, marketSaving && styles.disabled]} onPress={registerMarket} disabled={marketSaving}>
                {marketSaving ? <ActivityIndicator color={COLORS.white} /> : <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />}
                <Text style={styles.secondaryActionText}>Submit Market for Approval</Text>
              </Pressable>
              <Text style={styles.marketHint}>Accepting an invitation does not start Stripe billing. Recurring market membership charges require separate explicit consent.</Text>
            </View>
          )}
        </View>
  );
}
