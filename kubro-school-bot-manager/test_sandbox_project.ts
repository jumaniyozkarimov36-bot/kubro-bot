import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";

async function test() {
  try {
    const projectId = "ais-asia-southeast1-b44818abe2";
    console.log("Initializing admin app with project ID:", projectId);
    
    admin.initializeApp({
      projectId: projectId,
    });
    
    console.log("Getting default Firestore database...");
    const db = getFirestore();
    
    console.log("Testing read...");
    const snapshot = await db.collection("registrations").get();
    console.log("Success! Read", snapshot.size, "documents.");
  } catch (error) {
    console.error("Test failed:", error);
  }
}

test();
