import React, { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import { AuthProvider } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';
import AppNavigator from './src/navigation/AppNavigator';

// react-native-web's Alert.alert is a no-op; map it to browser dialogs so confirmations work on PC
if (Platform.OS === 'web') {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    if (!buttons || buttons.length === 0) {
      window.alert(text);
      return;
    }
    if (buttons.length === 1) {
      window.alert(text);
      buttons[0].onPress?.();
      return;
    }
    const cancelBtn = buttons.find((b) => b.style === 'cancel') || buttons[0];
    const confirmBtn = buttons.find((b) => b !== cancelBtn) || buttons[buttons.length - 1];
    if (window.confirm(text)) {
      confirmBtn.onPress?.();
    } else {
      cancelBtn.onPress?.();
    }
  };
}

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('koe-web-polish')) return;
    const style = document.createElement('style');
    style.id = 'koe-web-polish';
    style.textContent = `
      body { background: #F3F6F3; -webkit-font-smoothing: antialiased; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      input, textarea { outline-color: #1B6B4F; }
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-thumb { background: #CBD5CE; border-radius: 99px; }
    `;
    document.head.appendChild(style);
  }, []);

  return (
    <AuthProvider>
      <CartProvider>
        <AppNavigator />
      </CartProvider>
    </AuthProvider>
  );
}