using System;
using System.Security.Cryptography;
using System.Text;

namespace mobile_backend.Services
{
    public static class SecretProtector
    {
        public const string DpapiPrefix = "DPAPI:";
        private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("SESI-SRS-Secret-v1");

        public static string ProtectForLocalMachine(string plaintext)
        {
            if (string.IsNullOrEmpty(plaintext))
                return string.Empty;

            if (!OperatingSystem.IsWindows())
                return plaintext;

            var bytes = Encoding.UTF8.GetBytes(plaintext);
            var cipher = ProtectedData.Protect(bytes, Entropy, DataProtectionScope.LocalMachine);
            return $"{DpapiPrefix}{Convert.ToBase64String(cipher)}";
        }

        public static string UnprotectOrRaw(string? value)
        {
            var trimmed = (value ?? string.Empty).Trim();
            if (string.IsNullOrEmpty(trimmed))
                return string.Empty;

            if (!trimmed.StartsWith(DpapiPrefix, StringComparison.Ordinal))
                return trimmed;

            if (!OperatingSystem.IsWindows())
                return string.Empty;

            var payload = trimmed[DpapiPrefix.Length..].Trim();
            var cipher = Convert.FromBase64String(payload);
            var plain = ProtectedData.Unprotect(cipher, Entropy, DataProtectionScope.LocalMachine);
            return Encoding.UTF8.GetString(plain);
        }
    }
}
