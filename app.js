
import { auth, db, ADMIN_UID } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const $ = id => document.getElementById(id);

let currentUser = null;

const isAdmin = () => currentUser?.uid === ADMIN_UID;

const say = message => $("notice").textContent = message;

const safe = value =>
  String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

$("year").textContent = new Date().getFullYear();

$("togglePassword").addEventListener("click", () => {
  const field = $("password");
  field.type = field.type === "password" ? "text" : "password";
  $("togglePassword").textContent =
    field.type === "password" ? "Afficher" : "Masquer";
});

$("registerBtn").addEventListener("click", async () => {
  const name = $("name").value.trim();
  const email = $("email").value.trim();
  const password = $("password").value;
  const role = $("role").value;

  if (!name || !email || password.length < 6) {
    return say("Entrez votre nom, votre e-mail et un mot de passe d'au moins 6 caractères.");
  }

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    const wantsSeller = role === "seller" || role === "both";

    await setDoc(doc(db, "users", credential.user.uid), {
      name,
      email,
      role,
      sellerStatus: wantsSeller ? "pending" : "not_applicable",
      createdAt: new Date().toISOString()
    });

    say(
      wantsSeller
        ? "Compte créé. Votre demande vendeur attend l'approbation."
        : "Compte créé avec succès."
    );

  } catch (error) {
    say("Erreur : " + error.message);
  }
});

$("loginBtn").addEventListener("click", async () => {
  try {
    await signInWithEmailAndPassword(
      auth,
      $("email").value.trim(),
      $("password").value
    );

    say("Connexion réussie.");

  } catch (error) {
    say("Erreur : " + error.message);
  }
});

$("resetBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();

  if (!email) {
    return say("Entrez d'abord votre adresse e-mail.");
  }

  try {
    await sendPasswordResetEmail(auth, email);
    say("Lien de réinitialisation envoyé par e-mail.");

  } catch (error) {
    say("Erreur : " + error.message);
  }
});

$("logoutBtn").addEventListener("click", () => signOut(auth));

$("loadUsers").addEventListener("click", loadUsers);

$("refreshProducts").addEventListener("click", loadProducts);

$("productForm").addEventListener("submit", submitProduct);

onAuthStateChanged(auth, async user => {
  currentUser = user;

  $("authArea").hidden = !!user;
  $("signedIn").hidden = !user;
  $("sellerPanel").hidden = true;
  $("ordersPanel").hidden = !user;
  $("adminPanel").hidden = !isAdmin();

  if (!user) {
    $("welcome").textContent = "";
    $("roleStatus").textContent = "";
    $("adminPanel").hidden = true;

    await loadProducts();
    return;
  }

  $("welcome").textContent = "Connecté : " + user.email;

  try {
    const snap = await getDoc(doc(db, "users", user.uid));

    if (!snap.exists()) {
      $("roleStatus").textContent =
        "Profil introuvable. Contactez l'administration.";
      return;
    }

    const profile = snap.data();

    if (isAdmin()) {
      $("roleStatus").textContent = "Administrateur principal";
      $("adminPanel").hidden = false;
      await loadAdminData();

    } else {
      const wantsSeller =
        profile.role === "seller" || profile.role === "both";

      $("roleStatus").textContent =
        "Compte : " + profile.role +
        (wantsSeller
          ? " — statut vendeur : " + (profile.sellerStatus || "pending")
          : "");

      $("sellerPanel").hidden =
        !wantsSeller || profile.sellerStatus !== "approved";

      $("sellerStatus").textContent =
        profile.sellerStatus === "approved"
          ? "Votre compte vendeur est approuvé."
          : "Votre demande vendeur est en attente de validation.";

      await loadMyOrders();
    }

  } catch (error) {
    say("Erreur de profil : " + error.message);
  }

  await loadProducts();
});

async function loadUsers() {
  if (!isAdmin()) return say("Accès refusé.");

  const target = $("users");
  target.textContent = "Chargement…";

  try {
    const result = await getDocs(collection(db, "users"));

    target.replaceChildren();

    if (result.empty) {
      target.textContent = "Aucun utilisateur.";
      return;
    }

    result.forEach(snap => {
      const u = snap.data();
      const div = document.createElement("div");

      div.className = "admin-card";

      div.textContent =
        `${u.name || "Sans nom"} • ${u.email || ""} • ${u.role || ""} • vendeur : ${u.sellerStatus || "—"}`;

      target.append(div);
    });

  } catch (error) {
    target.textContent = "Erreur : " + error.message;
  }
}

async function loadAdminData() {
  if (!isAdmin()) return;

  await Promise.all([
    loadSellerRequests(),
    loadPendingProducts(),
    loadAdminOrders()
  ]);
}

async function loadSellerRequests() {
  const target = $("sellerRequests");
  target.textContent = "Chargement…";

  try {
    const result = await getDocs(
      query(
        collection(db, "users"),
        where("sellerStatus", "==", "pending")
      )
    );

    target.replaceChildren();

    if (result.empty) {
      target.textContent = "Aucune demande en attente.";
      return;
    }

    result.forEach(snap => {
      const u = snap.data();

      const card = document.createElement("div");
      card.className = "admin-card";

      const info = document.createElement("p");
      info.textContent =
        `${u.name || "Sans nom"} — ${u.email || ""} — ${u.role || ""}`;

      const approve = document.createElement("button");
      approve.textContent = "Approuver";
      approve.addEventListener("click", () =>
        setSellerStatus(snap.id, "approved")
      );

      const reject = document.createElement("button");
      reject.textContent = "Refuser";
      reject.className = "secondary";
      reject.addEventListener("click", () =>
        setSellerStatus(snap.id, "rejected")
      );

      card.append(info, approve, reject);
      target.append(card);
    });

  } catch (error) {
    target.textContent = "Erreur : " + error.message;
  }
}

async function setSellerStatus(uid, status) {
  if (!isAdmin()) return say("Accès refusé.");

  try {
    await updateDoc(doc(db, "users", uid), {
      sellerStatus: status
    });

    say("Statut vendeur mis à jour.");
    await loadSellerRequests();

  } catch (error) {
    say("Erreur : " + error.message);
  }
}

async function submitProduct(event) {
  event.preventDefault();

  if (!currentUser) return say("Connectez-vous.");

  try {
    const profile = await getDoc(
      doc(db, "users", currentUser.uid)
    );

    if (
      !profile.exists() ||
      profile.data().sellerStatus !== "approved"
    ) {
      return say("Votre compte vendeur doit être approuvé.");
    }

    const price = Number($("productPrice").value);

    if (!Number.isFinite(price) || price <= 0) {
      return say("Entrez un prix valide.");
    }

    await addDoc(collection(db, "products"), {
      title: $("productTitle").value.trim(),
      description: $("productDescription").value.trim(),
      price,
      category: $("productCategory").value,
      imageUrl: $("productImage").value.trim(),
      sellerId: currentUser.uid,
      sellerEmail: currentUser.email,
      status: "pending",
      createdAt: new Date().toISOString()
    });

    $("productForm").reset();

    say("Produit soumis. Il sera visible après validation.");

    if (isAdmin()) {
      await loadPendingProducts();
    }

  } catch (error) {
    say("Erreur : " + error.message);
  }
}

async function loadProducts() {
  const target = $("products");
  target.textContent = "Chargement des produits…";

  try {
    const result = await getDocs(
      query(
        collection(db, "products"),
        where("status", "==", "approved")
      )
    );

    target.replaceChildren();

    if (result.empty) {
      target.textContent = "Aucun produit publié pour le moment.";
      return;
    }

    result.forEach(snap => {
      const p = snap.data();

      const card = document.createElement("article");
      card.className = "product-card";

      if (p.imageUrl) {
        const img = document.createElement("img");

        img.src = p.imageUrl;
        img.alt = p.title || "Produit";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => img.remove();

        card.append(img);
      }

      const title = document.createElement("h3");
      title.textContent = p.title || "Produit";

      const desc = document.createElement("p");
      desc.textContent = p.description || "";

      const price = document.createElement("p");
      price.className = "price";
      price.textContent = "$" + Number(p.price || 0).toFixed(2);

      const category = document.createElement("p");
      category.className = "muted small";
      category.textContent = p.category || "";

      const buy = document.createElement("button");
      buy.textContent = "Commander";

      buy.addEventListener("click", () =>
        createOrder(snap.id, p)
      );

      card.append(title, desc, price, category, buy);
      target.append(card);
    });

  } catch (error) {
    target.textContent = "Erreur de chargement : " + error.message;
  }
}

async function createOrder(productId, product) {
  if (!currentUser) {
    return say("Connectez-vous pour commander.");
  }

  if (product.sellerId === currentUser.uid) {
    return say("Vous ne pouvez pas commander votre propre produit.");
  }

  try {
    await addDoc(collection(db, "orders"), {
      productId,
      productTitle: product.title,
      price: product.price,
      buyerId: currentUser.uid,
      buyerEmail: currentUser.email,
      sellerId: product.sellerId,
      status: "pending",
      createdAt: new Date().toISOString()
    });

    say(
      "Demande de commande enregistrée. Le paiement n'est pas encore activé."
    );

    await loadMyOrders();

  } catch (error) {
    say("Erreur : " + error.message);
  }
}

async function loadMyOrders() {
  if (!currentUser) return;

  const target = $("orders");

  try {
    const buyer = await getDocs(
      query(
        collection(db, "orders"),
        where("buyerId", "==", currentUser.uid)
      )
    );

    const seller = await getDocs(
      query(
        collection(db, "orders"),
        where("sellerId", "==", currentUser.uid)
      )
    );

    target.replaceChildren();

    const seen = new Set();

    [...buyer.docs, ...seller.docs].forEach(snap => {
      if (seen.has(snap.id)) return;

      seen.add(snap.id);

      const o = snap.data();
      const div = document.createElement("div");

      div.className = "order-card";

      div.textContent =
        `${o.productTitle || "Commande"} — $${Number(o.price || 0).toFixed(2)} — ${o.status || "pending"}`;

      target.append(div);
    });

    if (!seen.size) {
      target.textContent = "Aucune commande pour le moment.";
    }

  } catch (error) {
    target.textContent = "Erreur : " + error.message;
  }
}

async function loadAdminOrders() {
  const target = $("adminOrders");

  try {
    const result = await getDocs(collection(db, "orders"));

    target.replaceChildren();

    if (result.empty) {
      target.textContent = "Aucune commande.";
      return;
    }

    result.forEach(snap => {
      const o = snap.data();
      const div = document.createElement("div");

      div.className = "admin-card";

      div.textContent =
        `${o.productTitle || "Commande"} — ${o.buyerEmail || ""} — $${Number(o.price || 0).toFixed(2)} — ${o.status || "pending"}`;

      target.append(div);
    });

  } catch (error) {
    target.textContent = "Erreur : " + error.message;
  }
}

async function loadPendingProducts() {
  const target = $("pendingProducts");

  try {
    const result = await getDocs(
      query(
        collection(db, "products"),
        where("status", "==", "pending")
      )
    );

    target.replaceChildren();

    if (result.empty) {
      target.textContent = "Aucun produit à valider.";
      return;
    }

    result.forEach(snap => {
      const p = snap.data();

      const card = document.createElement("div");
      card.className = "admin-card";

      const info = document.createElement("p");
      info.textContent =
        `${p.title || "Produit"} — $${Number(p.price || 0).toFixed(2)} — ${p.sellerEmail || ""}`;

      const approve = document.createElement("button");
      approve.textContent = "Publier";
      approve.addEventListener("click", () =>
        moderateProduct(snap.id, "approved")
      );

      const reject = document.createElement("button");
      reject.textContent = "Refuser";
      reject.className = "secondary";
      reject.addEventListener("click", () =>
        moderateProduct(snap.id, "rejected")
      );

      card.append(info, approve, reject);
      target.append(card);
    });

  } catch (error) {
    target.textContent = "Erreur : " + error.message;
  }
}

async function moderateProduct(id, status) {
  if (!isAdmin()) return;

  try {
    await updateDoc(doc(db, "products", id), {
      status
    });

    say("Produit mis à jour.");

    await loadPendingProducts();
    await loadProducts();

  } catch (error) {
    say("Erreur : " + error.message);
  }
}
