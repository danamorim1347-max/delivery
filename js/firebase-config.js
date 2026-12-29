// Configuração única do Firebase do XMenu.
// A apiKey identifica o projeto; quem protege os dados são as regras
// do Firestore/Storage (firestore.rules e storage.rules) e o login.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyCZwWklTlIDsB4HJENTsL0CLKI4rOKwMQg",
  authDomain: "admin-5b03c.firebaseapp.com",
  projectId: "admin-5b03c",
  storageBucket: "admin-5b03c.firebasestorage.app",
  messagingSenderId: "590351148815",
  appId: "1:590351148815:web:e8f691597ab8e08a9cc07a",
  measurementId: "G-BWWL0QQFH6"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const authPronto = setPersistence(auth, browserLocalPersistence).catch(() => {});
export const storage = getStorage(app);

// Endereço da pasta onde o sistema está publicado (funciona na raiz
// do domínio e em subpasta, ex.: GitHub Pages /delivery/).
export function urlDoSistema(arquivo) {
  return new URL(arquivo, window.location.href).href;
}
