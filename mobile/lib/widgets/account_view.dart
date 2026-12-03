import 'package:material_ui/material_ui.dart';

import '../services/app_store.dart';

void accountMessage(BuildContext context, Object e) =>
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(e.toString().replaceFirst('Bad state: ', ''))),
    );

class SignInPage extends StatefulWidget {
  final AppStore store;
  final VoidCallback? onSuccess;
  const SignInPage({super.key, required this.store, this.onSuccess});
  @override
  State<SignInPage> createState() => _SignInPageState();
}

class _SignInPageState extends State<SignInPage> {
  final email = TextEditingController(),
      password = TextEditingController(),
      name = TextEditingController();
  String mode = 'login', error = '', message = '';
  bool busy = false, obscure = true;
  @override
  void dispose() {
    email.dispose();
    password.dispose();
    name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: widget.onSuccess != null
        ? AppBar(title: const Text('Your FOODY account'))
        : null,
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 500),
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.all(26),
          children: [
            const Text(
              'FOODY',
              style: TextStyle(
                fontSize: 37,
                fontWeight: FontWeight.w900,
                color: Color(0xffed7853),
              ),
            ),
            const SizedBox(height: 30),
            Text(
              mode == 'login'
                  ? 'Welcome back.'
                  : mode == 'register'
                  ? 'Good food starts with you.'
                  : 'Let’s get you back in.',
              style: const TextStyle(fontSize: 29, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 10),
            Text(
              mode == 'register'
                  ? 'Your own private space for favourites, addresses and orders. We’ll email a secure link to choose your password.'
                  : mode == 'forgot'
                  ? 'We’ll send a secure password reset link to your email.'
                  : 'Your favourites. Your orders. All together.',
            ),
            const SizedBox(height: 25),
            if (mode == 'register') ...[
              TextField(
                controller: name,
                autofillHints: const [AutofillHints.name],
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(labelText: 'Your name'),
              ),
              const SizedBox(height: 13),
            ],
            TextField(
              controller: email,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              autocorrect: false,
              decoration: const InputDecoration(labelText: 'Email'),
            ),
            if (mode == 'login') ...[
              const SizedBox(height: 13),
              TextField(
                controller: password,
                obscureText: obscure,
                autocorrect: false,
                enableSuggestions: false,
                autofillHints: const [AutofillHints.password],
                decoration: InputDecoration(
                  labelText: 'Password',
                  suffixIcon: IconButton(
                    onPressed: () => setState(() => obscure = !obscure),
                    icon: Icon(
                      obscure
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                  ),
                ),
              ),
            ],
            if (error.isNotEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Text(error, style: const TextStyle(color: Colors.red)),
              ),
            if (message.isNotEmpty)
              Container(
                margin: const EdgeInsets.symmetric(vertical: 14),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: const Color(0xffedf2e3),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(message),
              ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: busy ? null : submit,
              child: Text(
                busy
                    ? 'Please wait…'
                    : mode == 'login'
                    ? 'Sign in'
                    : mode == 'register'
                    ? 'Email my sign-up link'
                    : 'Send reset link',
              ),
            ),
            if (mode == 'login')
              TextButton(
                onPressed: () => change('forgot'),
                child: const Text('Forgot your password?'),
              ),
            TextButton(
              onPressed: () => change(mode == 'login' ? 'register' : 'login'),
              child: Text(
                mode == 'login'
                    ? 'New here? Create an account'
                    : 'Back to sign in',
              ),
            ),
            const SizedBox(height: 20),
            const Text(
              'We use your account details to fulfil your orders. Card details are entered only on PayHere, never in this app.',
              style: TextStyle(fontSize: 12, color: Color(0xff7d8676)),
            ),
          ],
        ),
      ),
    ),
  );
  void change(String next) => setState(() {
    mode = next;
    error = '';
    message = '';
    password.clear();
  });
  Future<void> submit() async {
    setState(() {
      busy = true;
      error = '';
      message = '';
    });
    try {
      if (mode == 'login') {
        await widget.store.login(email.text, password.text);
        if (mounted) widget.onSuccess?.call();
      } else {
        final result = mode == 'register'
            ? await widget.store.register(name.text, email.text)
            : await widget.store.forgotPassword(email.text);
        if (mounted) setState(() => message = result);
      }
    } catch (e) {
      if (mounted) {
        setState(() => error = e.toString().replaceFirst('Bad state: ', ''));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }
}

class AccountView extends StatelessWidget {
  final AppStore store;
  const AccountView({super.key, required this.store});
  @override
  Widget build(BuildContext context) {
    if (!store.loggedIn) return SignInPage(store: store);
    final user = store.user!;
    return ListView(
      padding: const EdgeInsets.all(22),
      children: [
        const Text(
          'Your own little corner.',
          style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 18),
        Card(
          color: Colors.white,
          child: ListTile(
            leading: const CircleAvatar(child: Icon(Icons.person_outline)),
            title: Text(
              user['name'].toString(),
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            subtitle: Text('${user['email']}\nVerified account'),
            isThreeLine: true,
            trailing: IconButton(
              tooltip: 'Edit profile',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () => editProfile(context),
            ),
          ),
        ),
        const SizedBox(height: 20),
        const Text(
          'Saved addresses',
          style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
        ),
        if (store.addresses.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 18),
            child: Text(
              'Save a delivery pin during checkout. Your addresses will appear here.',
            ),
          ),
        for (final a in store.addresses)
          Card(
            color: Colors.white,
            child: ListTile(
              leading: const Icon(Icons.location_on_outlined),
              title: Text(a['label'].toString()),
              subtitle: Text(a['address'].toString()),
              trailing: IconButton(
                tooltip: 'Remove address',
                icon: const Icon(Icons.delete_outline),
                onPressed: () async {
                  try {
                    await store.removeAddress(a['id'].toString());
                  } catch (e) {
                    if (context.mounted) accountMessage(context, e);
                  }
                },
              ),
            ),
          ),
        const Divider(height: 35),
        ListTile(
          leading: const Icon(Icons.lock_outline),
          title: const Text('Change password'),
          subtitle: const Text('Other signed-in devices will be signed out.'),
          onTap: () => passwordDialog(context),
        ),
        ListTile(
          leading: const Icon(Icons.shield_outlined),
          title: const Text('Your privacy'),
          onTap: () => showDialog<void>(
            context: context,
            builder: (c) => AlertDialog(
              title: const Text('Your food. Your privacy.'),
              content: const SingleChildScrollView(
                child: Text(
                  'Your account shows only your own orders, favourites and delivery addresses. The restaurant owner can see the details needed to fulfil your order.\n\nCard numbers and CVV stay with PayHere. We never ask for them here.\n\nYou can delete saved addresses or your account. Active orders must finish first. When an account is deleted, contact details are removed and financial records remain without those contact details.',
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(c),
                  child: const Text('Got it'),
                ),
              ],
            ),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.delivery_dining),
          title: const Text('Restaurant delivery · 15 km'),
          subtitle: const Text(
            'Choose your own map pin and address at checkout. Delivery fees are shown before ordering.',
          ),
        ),
        ListTile(
          leading: const Icon(Icons.logout),
          title: const Text('Sign out'),
          onTap: () async {
            try {
              await store.logout();
            } catch (e) {
              if (context.mounted) accountMessage(context, e);
            }
          },
        ),
        if (user['role'] == 'Customer')
          ListTile(
            leading: const Icon(
              Icons.person_remove_outlined,
              color: Colors.red,
            ),
            title: const Text(
              'Delete my account',
              style: TextStyle(color: Colors.red),
            ),
            onTap: () => deleteDialog(context),
          ),
        const SizedBox(height: 20),
        const Center(
          child: Text(
            'FOODY · 1.1.0',
            style: TextStyle(color: Color(0xff7d8676), fontSize: 12),
          ),
        ),
      ],
    );
  }

  Future<void> editProfile(BuildContext context) async {
    String name = store.user!['name'].toString(),
        phone = store.user!['phone'].toString();
    final result = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Your details'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              initialValue: name,
              onChanged: (v) => name = v,
              decoration: const InputDecoration(labelText: 'Name'),
            ),
            const SizedBox(height: 12),
            TextFormField(
              initialValue: phone,
              onChanged: (v) => phone = v,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Mobile number'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (result == true) {
      try {
        await store.updateProfile(name, phone);
      } catch (e) {
        if (context.mounted) accountMessage(context, e);
      }
    }
  }

  Future<void> passwordDialog(BuildContext context) async {
    String current = '', next = '';
    final result = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Change password'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              obscureText: true,
              onChanged: (v) => current = v,
              decoration: const InputDecoration(labelText: 'Current password'),
            ),
            const SizedBox(height: 12),
            TextField(
              obscureText: true,
              onChanged: (v) => next = v,
              decoration: const InputDecoration(
                labelText: 'New password · 12+ characters',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Update'),
          ),
        ],
      ),
    );
    if (result == true) {
      try {
        await store.changePassword(current, next);
        if (context.mounted) accountMessage(context, 'Password updated.');
      } catch (e) {
        if (context.mounted) accountMessage(context, e);
      }
    }
  }

  Future<void> deleteDialog(BuildContext context) async {
    String password = '';
    final result = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Delete your account?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Your addresses and contact details will be removed. Financial records remain without those contact details. This cannot be undone.',
            ),
            const SizedBox(height: 18),
            TextField(
              obscureText: true,
              onChanged: (v) => password = v,
              decoration: const InputDecoration(
                labelText: 'Confirm your password',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Keep my account'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text(
              'Delete account',
              style: TextStyle(color: Colors.red),
            ),
          ),
        ],
      ),
    );
    if (result == true) {
      try {
        await store.deleteAccount(password);
      } catch (e) {
        if (context.mounted) accountMessage(context, e);
      }
    }
  }
}
