import { requireAuth, showToast, updateHeaderProfile } from "./auth-guard.js";
import { api } from "./api.js";

const FIELD_IDS = [
    "businessName",
    "ownerName",
    "registrationNumber",
    "businessType",
    "industry",
    "establishmentYear",
    "employeeCount",
    "address",
    "city",
    "state",
    "phone",
    "businessEmail"
];

function computeLiveCompletion() {
    const filled = FIELD_IDS.filter((id) => {
        const el = document.getElementById(id);
        return el && el.value.trim().length > 0;
    }).length;
    const pct = Math.round((filled / FIELD_IDS.length) * 100);
    document.getElementById("completionPct").textContent = `${pct}%`;
    document.getElementById("completionBar").style.width = `${pct}%`;
    return pct;
}

async function initBusinessProfile() {
    const { session } = await requireAuth({ activeNav: "profile" });

    const loadingEl = document.getElementById("profileLoading");
    const form = document.getElementById("businessForm");
    const alertEl = document.getElementById("profileAlert");
    const saveBtn = document.getElementById("saveProfileBtn");

    try {
        const res = await api.get("/business");
        if (res.exists && res.business) {
            for (const id of FIELD_IDS) {
                const el = document.getElementById(id);
                if (el && res.business[id] !== undefined && res.business[id] !== null) {
                    el.value = String(res.business[id]);
                }
            }
        } else if (session?.user) {
            document.getElementById("ownerName").value = session.user.fullName || "";
            document.getElementById("businessEmail").value = session.user.email || "";
            document.getElementById("phone").value = session.user.phone || "";
        }
        computeLiveCompletion();
    } catch (err) {
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    } finally {
        loadingEl.classList.add("hidden");
        form.classList.remove("hidden");
    }

    for (const id of FIELD_IDS) {
        document.getElementById(id)?.addEventListener("input", computeLiveCompletion);
        document.getElementById(id)?.addEventListener("change", computeLiveCompletion);
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        alertEl.className = "form-alert";

        const payload = {};
        for (const id of FIELD_IDS) {
            payload[id] = document.getElementById(id).value.trim();
        }
        payload.establishmentYear = Number(payload.establishmentYear);
        payload.employeeCount = Number(payload.employeeCount);

        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";

        try {
            const saved = await api.put("/business", payload);
            computeLiveCompletion();
            updateHeaderProfile({
                ...session,
                businessName: saved.business.businessName
            });
            alertEl.textContent = `Business profile saved (${saved.business.profileCompletion}% complete).`;
            alertEl.className = "form-alert show success";
            showToast("Business profile saved to Firestore.", "success");
        } catch (err) {
            const msg = Array.isArray(err.details) ? err.details.join(" ") : err.message;
            alertEl.textContent = msg;
            alertEl.className = "form-alert show error";
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = "Save Business Profile";
        }
    });
}

initBusinessProfile();
