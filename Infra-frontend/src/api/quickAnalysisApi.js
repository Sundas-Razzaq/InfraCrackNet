import authApi from "./authApi";

// QUICK ANALYSIS: run the AI models on one image. Nothing is saved on the server.
export const runQuickAnalysis = async (file) => {
    const formData = new FormData();
    formData.append("image", file, file.name);

    const { data } = await authApi.post("/analysis/quick", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000, // models can take a while on CPU
    });

    return data;
};
