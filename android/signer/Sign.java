import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Collections;

public class Sign {
    public static void main(String[] a) throws Exception {
        String ksPath = a[0], pass = a[1], alias = a[2];
        File in = new File(a[3]), out = new File(a[4]);
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (FileInputStream f = new FileInputStream(ksPath)) { ks.load(f, pass.toCharArray()); }
        PrivateKey key = (PrivateKey) ks.getKey(alias, pass.toCharArray());
        X509Certificate cert = (X509Certificate) ks.getCertificate(alias);
        ApkSigner.SignerConfig sc = new ApkSigner.SignerConfig.Builder("DOCKET", key, Collections.singletonList(cert)).build();
        new ApkSigner.Builder(Collections.singletonList(sc)).setInputApk(in).setOutputApk(out)
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setMinSdkVersion(24).setCreatedBy("Docket build").build().sign();
        ApkVerifier.Result r = new ApkVerifier.Builder(out).setMinCheckedPlatformVersion(24).build().verify();
        System.out.println("verified=" + r.isVerified() + " v1=" + r.isVerifiedUsingV1Scheme() + " v2=" + r.isVerifiedUsingV2Scheme()
            + " errors=" + r.getErrors() + " warnings=" + r.getWarnings());
        for (X509Certificate c : r.getSignerCertificates()) System.out.println("signer: " + c.getSubjectX500Principal().getName());
        if (!r.isVerified()) System.exit(2);
    }
}
