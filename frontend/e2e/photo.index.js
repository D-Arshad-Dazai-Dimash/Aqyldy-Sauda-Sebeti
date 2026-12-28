// Entry file for the iPhone simulator test of the photo picker
// (.github/workflows/ios-photo-test.yml). It is not part of the app.
import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { AppRegistry, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AddProductScreen from '../src/screens/AddProductScreen';
import { name as appName } from '../app.json';

// A journal of what happened and when, shown on screen for the test script.
const journal = [];
let refresh = () => {};
const started = Date.now();
const log = (text) => {
  journal.push(`${((Date.now() - started) / 1000).toFixed(1)} ${text}`);
  refresh(journal.length);
};

const picker = require('react-native-image-picker');
for (const name of ['launchImageLibrary', 'launchCamera']) {
  const original = picker[name];
  picker[name] = async (...args) => {
    log(`${name}`);
    const result = await original(...args);
    log(result.didCancel ? 'cancelled' : result.errorCode ? `error ${result.errorCode}` : 'photo');
    return result;
  };
}
const modalModule = require('react-native/Libraries/Modal/Modal');
const RealModal = modalModule.default;
modalModule.default = function LoggedModal(props) {
  const isPhotoSheet = props.animationType === 'fade';
  useEffect(() => {
    if (isPhotoSheet) log(props.visible ? 'sheet open' : 'sheet closed in JS');
  }, [isPhotoSheet, props.visible]);
  return (
    <RealModal
      {...props}
      onDismiss={() => {
        if (isPhotoSheet) log('sheet dismissed');
        props.onDismiss?.();
      }}
    />
  );
};

const route = { params: { barcode: '4870000000000' } };
const navigation = { goBack() {}, navigate() {} };

function PhotoTest() {
  const [round, setRound] = useState(0);
  const [, setCount] = useState(0);
  useEffect(() => { refresh = (count) => setTimeout(() => setCount(count), 0); }, []);
  return (
    <SafeAreaProvider>
      <AddProductScreen key={round} route={route} navigation={navigation} />
      <View style={styles.bar}>
        <Text onPress={() => setRound(round + 1)}>RESET</Text>
        <Text style={styles.journal}>{`JOURNAL ${journal.slice(-14).join(', ')}`}</Text>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  journal: { flex: 1, fontSize: 5, marginLeft: 10 },
  bar: {
    position: 'absolute', bottom: 40, left: 20, right: 20, height: 40,
    flexDirection: 'row', justifyContent: 'space-between', backgroundColor: 'white',
  },
});

AppRegistry.registerComponent(appName, () => PhotoTest);
