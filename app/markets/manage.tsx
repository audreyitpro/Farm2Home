import React, { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput } from "react-native";
import { router } from "expo-router";
import { supabase } from "../data/supabaseClient";
import { MarketPanel } from "../farmer/profile";

export default function ManageMarkets() {
  const [account, setAccount] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const {data} = supabase.auth.onAuthStateChange((_,session) => {
      setAccount(session?.user.email || session?.user.id || "");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function authenticate(register:boolean) {
    setBusy(true);
    try {
      const credentials = {email:email.trim(),password};
      const result = register ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      setPassword("");
      setMessage(result.data.session ? "" : "Check your email to confirm your account, then sign in.");
    } catch (e:any) { setMessage(e.message); }
    finally { setBusy(false); }
  }
  const input = {borderWidth:1,borderColor:"#AAC5B4",borderRadius:12,padding:14};
  return <ScrollView contentContainerStyle={{padding:20,paddingTop:60,gap:16,backgroundColor:"#F6FAF6",flexGrow:1}} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => router.replace("/")}><Text>Back to home</Text></Pressable>
    <Text style={{fontSize:26,fontWeight:"900",color:"#174B34"}}>Market manager</Text>
    {account ? <>
      <Pressable onPress={async () => {
        const {error} = await supabase.auth.signOut({scope:"local"});
        if (error) Alert.alert("Sign out",error.message);
      }}><Text>{account} | Sign out</Text></Pressable>
      <MarketPanel key={account} managerOnly />
    </> : account === "" && <>
      <Text>Use your existing account or register to manage a market. Each new market requires approval.</Text>
      <TextInput style={input} autoCapitalize="none" keyboardType="email-address" placeholder="Email" value={email} onChangeText={setEmail} />
      <TextInput style={input} secureTextEntry placeholder="Password" value={password} onChangeText={setPassword} />
      {!!message && <Text accessibilityRole="alert">{message}</Text>}
      {[false,true].map(register => <Pressable key={String(register)} disabled={busy} onPress={() => authenticate(register)}
        style={{backgroundColor:"#174B34",borderRadius:12,padding:16}}>
        <Text style={{color:"white",textAlign:"center",fontWeight:"800"}}>{register ? "Create account" : "Sign in"}</Text>
      </Pressable>)}
    </>}
  </ScrollView>;
}
