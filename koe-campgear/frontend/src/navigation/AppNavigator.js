import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { COLORS } from '../theme';

import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import HomeScreen from '../screens/user/HomeScreen';
import ProductDetailScreen from '../screens/user/ProductDetailScreen';
import CartScreen from '../screens/user/CartScreen';
import HistoryScreen from '../screens/user/HistoryScreen';
import ScheduleScreen from '../screens/user/ScheduleScreen';

import ManageOrdersScreen from '../screens/admin/ManageOrdersScreen';
import ManageProductsScreen from '../screens/admin/ManageProductsScreen';
import ManageBundlesScreen from '../screens/admin/ManageBundlesScreen';
import ManageCategoriesScreen from '../screens/admin/ManageCategoriesScreen';
import ManageBookingRulesScreen from '../screens/admin/ManageBookingRulesScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function TabIcon({ icon, focused }) {
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 12,
        backgroundColor: focused ? COLORS.primarySoft : 'transparent',
      }}
    >
      <Text style={{ fontSize: 15 }}>{icon}</Text>
    </View>
  );
}

const commonTabScreenOptions = {
  tabBarActiveTintColor: COLORS.primary,
  tabBarInactiveTintColor: COLORS.textMuted,
  tabBarStyle: {
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    height: 62,
    paddingBottom: 6,
    paddingTop: 6,
  },
  tabBarLabelStyle: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerStyle: {
    backgroundColor: COLORS.primary,
    elevation: 0,
    shadowOpacity: 0,
  },
  headerTintColor: '#fff',
  headerTitleStyle: {
    fontWeight: '800',
    fontSize: 17,
    letterSpacing: 0.3,
  },
};

function UserTabs() {
  const { cart } = useCart();
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <Tab.Navigator screenOptions={commonTabScreenOptions}>
      <Tab.Screen
        name="Katalog"
        component={HomeScreen}
        options={{
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon icon="🏕️" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Jadwal"
        component={ScheduleScreen}
        options={{
          title: 'Jadwal Alat',
          tabBarIcon: ({ focused }) => <TabIcon icon="📅" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Keranjang"
        component={CartScreen}
        options={{
          title: 'Cart',
          tabBarBadge: totalItems > 0 ? totalItems : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.amber, color: '#fff', fontWeight: 'bold' },
          tabBarIcon: ({ focused }) => <TabIcon icon="🛒" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Riwayat"
        component={HistoryScreen}
        options={{
          title: 'Pesanan Saya',
          tabBarIcon: ({ focused }) => <TabIcon icon="⏱️" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

function AdminTabs() {
  const { logout } = useAuth();

  return (
    <Tab.Navigator
      screenOptions={{
        ...commonTabScreenOptions,
        headerRight: () => (
          <TouchableOpacity
            onPress={logout}
            style={{
              marginRight: 16,
              backgroundColor: 'rgba(255,255,255,0.14)',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 99,
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Keluar</Text>
          </TouchableOpacity>
        ),
      }}
    >
      <Tab.Screen
        name="Pesanan"
        component={ManageOrdersScreen}
        options={{
          title: 'Admin · Pesanan',
          tabBarIcon: ({ focused }) => <TabIcon icon="📦" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Produk"
        component={ManageProductsScreen}
        options={{
          title: 'Admin · Produk',
          tabBarIcon: ({ focused }) => <TabIcon icon="🎒" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Paket"
        component={ManageBundlesScreen}
        options={{
          title: 'Admin · Paket',
          tabBarIcon: ({ focused }) => <TabIcon icon="🎁" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Kategori"
        component={ManageCategoriesScreen}
        options={{
          title: 'Admin · Kategori',
          tabBarIcon: ({ focused }) => <TabIcon icon="🏷️" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Aturan"
        component={ManageBookingRulesScreen}
        options={{
          title: 'Admin · Aturan',
          tabBarIcon: ({ focused }) => <TabIcon icon="⚙️" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const isAdmin = user?.role?.toLowerCase().trim() === 'admin';

  return (
    <NavigationContainer>
      <Stack.Navigator>
        {!user ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ headerShown: false }} />
          </>
        ) : isAdmin ? (
          <Stack.Screen name="AdminTabs" component={AdminTabs} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="UserTabs" component={UserTabs} options={{ headerShown: false }} />
            <Stack.Screen
              name="ProductDetail"
              component={ProductDetailScreen}
              options={{
                title: 'Detail Perlengkapan',
                headerStyle: { backgroundColor: COLORS.primary },
                headerTintColor: '#fff',
                headerTitleStyle: { fontWeight: '800' },
              }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
