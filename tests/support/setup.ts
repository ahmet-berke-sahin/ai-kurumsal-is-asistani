import { config } from "dotenv";

// Her test dosyası test veritabanına bağlanır.
config({ quiet: true });
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

// Testler gerçek AI sağlayıcısına ASLA istek atmaz (maliyet/kota): .env'deki anahtarlar yok sayılır.
// AI davranışı testlerde setProviderForTests() ile sahte sağlayıcıya bağlanır.
process.env.OPENAI_API_KEY = "";
process.env.GEMINI_API_KEY = "";
