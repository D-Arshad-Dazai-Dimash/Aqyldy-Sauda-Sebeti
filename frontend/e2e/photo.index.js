// Entry file for the iPhone simulator test of the photo picker
// (.github/workflows/ios-photo-test.yml). It is not part of the app.
import 'react-native-gesture-handler';
import React, { useState } from 'react';
import { AppRegistry, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AddProductScreen from '../src/screens/AddProductScreen';
import { name as appName } from '../app.json';

const route = { params: { barcode: '4870000000000' } };
const navigation = { goBack() {}, navigate() {} };

function PhotoTest() {
  const [round, setRound] = useState(0);
  return (
    <SafeAreaProvider>
      <AddProductScreen key={round} route={route} navigation={navigation} />
      <View style={styles.bar}>
        <Text onPress={() => setRound(round + 1)}>RESET</Text>
        <Text>{`ROUND ${round}`}</Text>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', bottom: 40, left: 20, right: 20, height: 40,
    flexDirection: 'row', justifyContent: 'space-between', backgroundColor: 'white',
  },
});

AppRegistry.registerComponent(appName, () => PhotoTest);
