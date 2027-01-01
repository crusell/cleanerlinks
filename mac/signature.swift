import CryptoKit
import Foundation

// Run from the repository root. Only the public key belongs in Git.
let args = CommandLine.arguments
let publicURL = URL(fileURLWithPath: "mac/release.pub")
func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data((reason + "\n").utf8))
    exit(1)
}
func run() throws {
    guard args.count == 4 || (args.count == 3 && args[1] == "init") else { fail("Expected init|sign|verify, key or signature path, manifest path") }
    let file = URL(fileURLWithPath: args[2])
    if args[1] == "init" {
        guard !FileManager.default.fileExists(atPath: publicURL.path) else { fail("Public key already exists") }
        let key = try SecureEnclave.MLDSA65.PrivateKey()
        try key.dataRepresentation.write(to: file, options: .withoutOverwriting)
        try key.publicKey.rawRepresentation.write(to: publicURL, options: .withoutOverwriting)
        return
    }
    let key = try MLDSA65.PublicKey(rawRepresentation: Data(contentsOf: publicURL))
    let manifest = URL(fileURLWithPath: args[3])
    let data = try Data(contentsOf: manifest)
    let signature: Data
    switch args[1] {
    case "sign":
        let signer = try SecureEnclave.MLDSA65.PrivateKey(dataRepresentation: Data(contentsOf: file))
        signature = try signer.signature(for: data)
    case "verify":
        signature = try Data(contentsOf: file)
    default: fail("Unknown command")
    }
    guard key.isValidSignature(signature, for: data) else { fail("Invalid ML-DSA-65 signature") }
    if args[1] == "sign" { try signature.write(to: manifest.appendingPathExtension("sig")) }
    print("Verified ML-DSA-65 signature")
}
do { try run() } catch { fail(error.localizedDescription) }
