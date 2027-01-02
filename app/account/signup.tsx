import { Redirect } from 'expo-router';

/** Accounts are made with Kakao on the login screen. Old links to the sign-up form still arrive here. */
export default function Signup() { return <Redirect href="/login" />; }
