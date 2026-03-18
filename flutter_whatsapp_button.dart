import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

class WhatsAppSupportButton extends StatelessWidget {
  final String phoneNumber = "258849006460";
  final String message = "Hello, I need assistance with the accounting application.";

  const WhatsAppSupportButton({super.key});

  Future<void> _launchWhatsApp() async {
    final String url = "https://wa.me/$phoneNumber?text=${Uri.encodeComponent(message)}";
    final Uri uri = Uri.parse(url);
    
    if (await canLaunchUrl(uri)) {
      await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
    } else {
      throw 'Could not launch $url';
    }
  }

  @override
  Widget build(BuildContext context) {
    return ElevatedButton.icon(
      onPressed: _launchWhatsApp,
      icon: const Icon(Icons.message, color: Colors.white),
      label: const Text(
        "Chat Support",
        style: TextStyle(fontWeight: FontWeight.bold),
      ),
      style: ElevatedButton.styleFrom(
        backgroundColor: const Color(0xFF25D366), // WhatsApp Green
        foregroundColor: Colors.white,
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
        shape: roundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
        ),
        elevation: 4,
      ),
    );
  }
}

// Usage Example:
// Scaffold(
//   body: Center(
//     child: WhatsAppSupportButton(),
//   ),
// )
