import { config } from "dotenv";

// Her test dosyası test veritabanına bağlanır.
config({ quiet: true });
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
