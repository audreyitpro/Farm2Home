import React from "react";
import { Redirect } from "expo-router";

// Old membership links now lead to the free customer marketplace.
export default function CustomerSubscription() {
  return <Redirect href="/customer/marketplace" />;
}
