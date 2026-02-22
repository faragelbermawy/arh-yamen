import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: "AIzaSyCCoUR5aCZ05rwdWgCJLTBgFN4TV1Co-M",
  authDomain: "arh-lltc-mdro.firebaseapp.com",
  databaseURL: "https://arh-ltc-mdro-hub-new-default-rtdb.firebaseio.com",
  projectId: "arh-ltc-mdro-hub-new",
  storageBucket: "arh-ltc-mdro-hub-new.firebasestorage.app",
  messagingSenderId: "313122444936",
  appId: "1:313122444936:web:096b3b30777dfc45e313d"
};

const app = initializeApp(firebaseConfig);
export const database = getDatabase(app);
