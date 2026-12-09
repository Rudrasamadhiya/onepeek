import { router } from 'expo-router';
import { Button } from 'react-native';
export default function Login() { return <Button title="Sign in" onPress={() => router.replace('/')} />; }
