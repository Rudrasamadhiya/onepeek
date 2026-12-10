package dev.onepeek.shop

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import androidx.navigation.compose.*

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xFF2E7D5B))) { ShopApp() } }
    }
}

val products = listOf("Mangoes" to "₹120", "Bread" to "₹45", "Milk" to "₹30", "Coffee" to "₹260",
    "Eggs" to "₹84", "Rice" to "₹96", "Paneer" to "₹110", "Tomatoes" to "₹40", "Bananas" to "₹60",
    "Atta" to "₹320", "Butter" to "₹58", "Green tea" to "₹199", "Honey" to "₹245", "Almonds" to "₹410")

@Composable
fun ShopApp() {
    val nav = rememberNavController()
    NavHost(nav, startDestination = "login") {
        composable("login") { Login(nav) }
        composable("otp") { Otp(nav) }
        composable("home") { Tabs(nav, "home") { Home(nav) } }
        composable("search") { Tabs(nav, "search") { Search() } }
        composable("cart") { Tabs(nav, "cart") { Cart(nav) } }
        composable("profile") { Tabs(nav, "profile") { Profile(nav) } }
        composable("product/{name}") { Product(nav, it.arguments?.getString("name") ?: "") }
        composable("checkout") { Checkout(nav) }
        composable("settings") { Page("Settings") { Text("Notifications: on"); Text("Language: English") } }
    }
}

@Composable
fun Page(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(title, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        content()
    }
}

@Composable
fun Login(nav: NavHostController) {
    var phone by remember { mutableStateOf("") }
    Page("Welcome to Corner Shop") {
        Text("Groceries at your door in 20 minutes.")
        OutlinedTextField(phone, { phone = it }, label = { Text("Phone number") })
        Button({ nav.navigate("otp") }, enabled = phone.length >= 10) { Text("Continue") }
    }
}

@Composable
fun Otp(nav: NavHostController) {
    var code by remember { mutableStateOf("") }
    Page("Enter the code") {
        Text("We sent a 6-digit code to your phone.")
        OutlinedTextField(code, { code = it }, label = { Text("Code") })
        Button({ nav.navigate("home") { popUpTo("login") { inclusive = true } } }, enabled = code.length == 6) { Text("Verify") }
    }
}

@Composable
fun Tabs(nav: NavHostController, current: String, content: @Composable () -> Unit) {
    Scaffold(bottomBar = {
        NavigationBar {
            listOf("home" to "Home", "search" to "Search", "cart" to "Cart", "profile" to "Profile").forEach { (route, label) ->
                NavigationBarItem(selected = route == current, onClick = {
                    if (route != current) nav.navigate(route) { popUpTo("home"); launchSingleTop = true }
                }, icon = { Text(label.take(1)) }, label = { Text(label) })
            }
        }
    }) { pad -> Box(Modifier.padding(pad)) { content() } }
}

@Composable
fun Home(nav: NavHostController) {
    androidx.compose.foundation.lazy.LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { Text("Corner Shop", style = androidx.compose.material3.MaterialTheme.typography.headlineMedium) }
        item { Text("Fresh today", color = Color.Gray) }
        items(products.size) { i ->
            val (name, price) = products[i]
            Card(Modifier.fillMaxWidth().clickable { nav.navigate("product/$name") }) {
                Row(Modifier.padding(16.dp)) { Text(name, Modifier.weight(1f)); Text(price) }
            }
        }
    }
}

@Composable
fun Search() = Page("Search") {
    var q by remember { mutableStateOf("") }
    OutlinedTextField(q, { q = it }, label = { Text("Search products") })
    products.filter { it.first.contains(q, true) }.forEach { Text(it.first) }
}

@Composable
fun Cart(nav: NavHostController) = Page("Your cart") {
    Text("Mangoes × 2 · ₹240")
    Button({ nav.navigate("checkout") }) { Text("Checkout") }
}

@Composable
fun Profile(nav: NavHostController) = Page("Profile") {
    TextButton({ nav.navigate("settings") }) { Text("Settings") }
    TextButton({ nav.navigate("login") { popUpTo(0) } }) { Text("Log out") }
}

@Composable
fun Product(nav: NavHostController, name: String) = Page(name) {
    Text(products.firstOrNull { it.first == name }?.second ?: "")
    Text("Picked fresh this morning.")
    Button({ nav.navigate("cart") }) { Text("Add to cart") }
}

@Composable
fun Checkout(nav: NavHostController) = Page("Checkout") {
    Text("Deliver to: Home")
    Text("Total ₹240")
    Button({}) { Text("Pay now") }
}
