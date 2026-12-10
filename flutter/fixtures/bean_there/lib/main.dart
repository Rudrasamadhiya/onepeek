// A small made-up café app for testing onepeek. Nothing real behind it.
import 'package:flutter/material.dart';

void main() => runApp(const BeanThere());

class BeanThere extends StatelessWidget {
  const BeanThere({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Bean There',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(colorSchemeSeed: const Color(0xFF7B4A2E), useMaterial3: true),
        home: const SignIn(),
      );
}

const drinks = [
  ('Flat white', '₹180', 'Velvety milk over a double shot.'),
  ('Cold brew', '₹220', 'Steeped for 18 hours. Smooth and strong.'),
  ('Masala chai', '₹120', 'Black tea, ginger, cardamom, milk.'),
];

class SignIn extends StatefulWidget {
  const SignIn({super.key});
  @override
  State<SignIn> createState() => _SignInState();
}

class _SignInState extends State<SignIn> {
  final email = TextEditingController();

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const SizedBox(height: 40),
              Text('Bean There', style: Theme.of(context).textTheme.headlineMedium),
              const Text('Order ahead, skip the queue.'),
              const SizedBox(height: 24),
              TextField(
                controller: email,
                decoration: const InputDecoration(labelText: 'Email', border: OutlineInputBorder()),
                onChanged: (_) => setState(() {}),
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: email.text.contains('@')
                    ? () => Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => const Home()))
                    : null,
                child: const Text('Continue'),
              ),
            ]),
          ),
        ),
      );
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int tab = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [const Menu(), const Orders(), const Account()];
    return Scaffold(
      appBar: AppBar(title: Text(['Menu', 'Your orders', 'Account'][tab])),
      body: pages[tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.local_cafe_outlined), label: 'Menu'),
          NavigationDestination(icon: Icon(Icons.receipt_long_outlined), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'Account'),
        ],
      ),
    );
  }
}

class Menu extends StatelessWidget {
  const Menu({super.key});
  @override
  Widget build(BuildContext context) => ListView(children: [
        for (final d in drinks)
          ListTile(
            title: Text(d.$1),
            subtitle: Text(d.$3),
            trailing: Text(d.$2),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => Drink(d))),
          ),
      ]);
}

class Drink extends StatelessWidget {
  const Drink(this.d, {super.key});
  final (String, String, String) d;
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(d.$1)),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(d.$2, style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 8),
            Text(d.$3),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const Basket())),
              child: const Text('Add to order'),
            ),
          ]),
        ),
      );
}

class Basket extends StatelessWidget {
  const Basket({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Basket')),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('1 × Flat white · ₹180'),
            const SizedBox(height: 24),
            FilledButton(onPressed: () {}, child: const Text('Pay now')),
          ]),
        ),
      );
}

class Orders extends StatelessWidget {
  const Orders({super.key});
  @override
  Widget build(BuildContext context) => ListView(children: const [
        ListTile(title: Text('Cold brew'), subtitle: Text('Yesterday · Collected')),
        ListTile(title: Text('Masala chai × 2'), subtitle: Text('Monday · Collected')),
      ]);
}

class Account extends StatelessWidget {
  const Account({super.key});
  @override
  Widget build(BuildContext context) => ListView(children: [
        ListTile(
          leading: const Icon(Icons.settings_outlined),
          title: const Text('Settings'),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const Settings())),
        ),
        ListTile(
          leading: const Icon(Icons.help_outline),
          title: const Text('Help centre'),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const Help())),
        ),
        ListTile(leading: const Icon(Icons.logout), title: const Text('Sign out'), onTap: () {}),
      ]);
}

class Settings extends StatefulWidget {
  const Settings({super.key});
  @override
  State<Settings> createState() => _SettingsState();
}

class _SettingsState extends State<Settings> {
  bool offers = true;
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Settings')),
        body: ListView(children: [
          SwitchListTile(title: const Text('Offers and news'), value: offers, onChanged: (v) => setState(() => offers = v)),
        ]),
      );
}

class Help extends StatelessWidget {
  const Help({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Help centre')),
        body: const Padding(padding: EdgeInsets.all(24), child: Text('Questions? Ask at the counter.')),
      );
}
