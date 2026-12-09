import { Link, router } from 'expo-router';
import { Text, Pressable } from 'react-native';
export default function Home() {
  return (
    <>
      <Link href="/profile"><Text>Profile</Text></Link>
      <Pressable onPress={() => router.push('/item/42')}><Text>Open item</Text></Pressable>
    </>
  );
}
