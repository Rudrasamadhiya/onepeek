import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Login from './src/Login';
import Home from './src/Home';
const Stack = createNativeStackNavigator();
export default function App({ user }: { user?: object }) {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        {!user ? <Stack.Screen name="Login" component={Login} /> : <Stack.Screen name="Home" component={Home} />}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
