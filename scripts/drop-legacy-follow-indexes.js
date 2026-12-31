// One-time migration for databases created before followModel was fixed.
// Old unique indexes on `follower` and `following` individually prevent a user
// from following more than one account or having more than one follower.
// The compound (follower, following) unique index remains in place.
import "dotenv/config";
import mongoose from "mongoose";
import { followModel } from "../src/models/followModel.js";

const url = process.env.MONGODB_URL;

if (!url) {
    console.error("MONGODB_URL is required.");
    process.exit(1);
}

const legacyIndexes = ["follower_1", "following_1"];

try {
    await mongoose.connect(url);
    const existing = await followModel.collection.indexes();

    for (const name of legacyIndexes) {
        if (existing.some((index) => index.name === name)) {
            await followModel.collection.dropIndex(name);
            console.log(`Dropped legacy index: ${name}`);
        } else {
            console.log(`Legacy index not present: ${name}`);
        }
    }

    await followModel.createIndexes();
    console.log("Follow indexes are up to date.");
} catch (error) {
    console.error("Failed to update follow indexes:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
