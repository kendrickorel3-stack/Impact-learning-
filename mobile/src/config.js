import * as Updates from 'expo-updates';

// Public values only (same as the website). Never put the service_role key here.
export const SUPABASE_URL = 'https://sghrrrnrnueoulcqsssa.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNnaHJycm5ybnVlb3VsY3Fzc3NhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg2MjExMDUsImV4cCI6MjEwNDE5NzEwNX0.RcAu_xDJ9IJY_8kKzNi_C1P_QFFLy72wFksf2TQvWtM';
export const SITE = 'https://impactlearningworld.com';

// The Google Play edition (EAS profile "production"). Google does not allow an
// app to sell digital courses outside Play Billing, so this edition shows no
// prices, checkout or renewal: students open courses they already have.
// The APK from our own site (profile "preview") keeps Flutterwave checkout.
export const PLAY = process.env.EXPO_PUBLIC_STORE === 'play' || Updates.channel === 'production';
