import Header from "../components/ui/Header";

import { Text, View } from "react-native";

export default function TestHeader() {
  return (
    <View style={{ flex: 1 }}>
      <Header />

      {/* dummy content */}
      <View style={{ padding: 20 }}>
        <Text>Ini halaman test Header</Text>
      </View>
    </View>
  );
}
