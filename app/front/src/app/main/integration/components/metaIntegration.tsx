"use client";

import { Button } from "@/components/Button/buttonComponent";
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { saveMetaToken, removeMetaToken, getMetaData, fetchMetaAdAccounts } from "../integrationActions";

type AdAccount = { id: string; account_id: string; name: string };

export default function MetaIntegration() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isConnected, setIsConnected] = useState(false);
    const [isConnecting, setIsConnecting] = useState(false);
    const [oauthError, setOauthError] = useState<string | null>(null);
    const [oauthSuccess, setOauthSuccess] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [fadingOut, setFadingOut] = useState(false);

    // Account selection state
    const [choosingAccount, setChoosingAccount] = useState(false);
    const [adAccounts, setAdAccounts] = useState<AdAccount[]>([]);
    const [selectedAccountId, setSelectedAccountId] = useState("");
    const [loadingAccounts, setLoadingAccounts] = useState(false);
    const [savingAccount, setSavingAccount] = useState(false);
    const [disconnecting, setDisconnecting] = useState(false);

    const loadAuthorizedAccounts = useCallback(async () => {
        setChoosingAccount(true);
        setLoadingAccounts(true);
        setLoading(false);

        try {
            const result = await fetchMetaAdAccounts();
            if (result.success && result.adAccounts.length > 0) {
                setAdAccounts(result.adAccounts);
                setSelectedAccountId(result.adAccounts[0].account_id);
            } else {
                setOauthError(result.message || "Nenhuma conta de anúncio encontrada.");
                setChoosingAccount(false);
            }
        } catch (err) {
            setOauthError("Erro ao buscar contas de anúncio.");
            setChoosingAccount(false);
            console.error("Error fetching ad accounts:", err);
        } finally {
            setLoadingAccounts(false);
        }
    }, []);

    // Handle OAuth callback params
    useEffect(() => {
        const success = searchParams.get('meta_success');
        const error = searchParams.get('meta_error');
        const errorDescription = searchParams.get('meta_error_description');

        if (success === 'true') {
            (async () => {
                await loadAuthorizedAccounts();
                router.replace('/main/integration?tab=meta');
            })();
        } else if (error) {
            setOauthError(errorDescription || error);
            setLoading(false);
            router.replace('/main/integration?tab=meta');
        }
    }, [searchParams, router, loadAuthorizedAccounts]);

    async function handleSaveAccount() {
        if (!choosingAccount || !selectedAccountId) return;

        const account = adAccounts.find(a => a.account_id === selectedAccountId);
        if (!account) return;

        setSavingAccount(true);
        setOauthError(null);

        try {
            const result = await saveMetaToken(account.account_id);
            if (result.success) {
                setOauthSuccess(result.message || "Dados do Meta salvos com sucesso!");
                setIsConnected(true);
                setChoosingAccount(false);
                setAdAccounts([]);
                setTimeout(() => {
                    setFadingOut(true);
                    setTimeout(() => {
                        setOauthSuccess(null);
                        setFadingOut(false);
                    }, 500);
                }, 4000);
            } else {
                setOauthError(result.message || "Erro ao salvar dados.");
            }
        } catch (err) {
            setOauthError("Erro ao salvar dados do Meta.");
            console.error("Error saving account:", err);
        } finally {
            setSavingAccount(false);
        }
    }

    async function handleConnectFacebook() {
        setIsConnecting(true);
        setOauthError(null);

        try {
            const response = await fetch('/api/meta/oauth/login');
            const data = await response.json();

            if (data.authUrl) {
                window.location.href = data.authUrl;
            } else {
                setOauthError(data.error || 'Erro ao iniciar conexão');
                setIsConnecting(false);
            }
        } catch (error) {
            setOauthError('Erro ao conectar com Facebook');
            setIsConnecting(false);
            console.error('Connection error:', error);
        }
    }

    async function handleDisconnect() {
        setDisconnecting(true);
        setOauthError(null);
        try {
            const result = await removeMetaToken();
            if (result.success) {
                setIsConnected(false);
                setOauthSuccess(null);
                setOauthError(null);
            } else {
                setOauthError(result.message || 'Erro ao desconectar');
            }
        } catch (error) {
            setOauthError('Erro ao desconectar');
            console.error('Disconnect error:', error);
        } finally {
            setDisconnecting(false);
        }
    }

    // Load existing meta data on mount (skip if OAuth callback will handle it)
    useEffect(() => {
        const hasOAuthParams = searchParams.get('meta_success') || searchParams.get('meta_error');
        if (hasOAuthParams) return;
        (async () => {
            try {
                const data = await getMetaData();
                if (data.success && data.metaData?.connected) {
                    setIsConnected(true);
                }
            } catch (err) {
                console.error('Error loading meta data:', err);
            } finally {
                setLoading(false);
            }
        })();
    }, [searchParams]);

    if (loading) {
        return <p className="mb-medium">Carregando informações...</p>;
    }

    return (
        <div className="flex flex-col pb-medium gap-default">
            {oauthSuccess && (
                <div className={`px-small py-extra-small border border-text-success rounded-small transition-opacity duration-500 ${fadingOut ? 'opacity-0' : 'opacity-100'}`}>
                    <p className="text-text-success">{oauthSuccess}</p>
                </div>
            )}

            {oauthError && (
                <div className="px-small py-extra-small border border-text-error rounded-small">
                    <p className="text-text-error">Erro: {oauthError}</p>
                </div>
            )}

            <div className="flex flex-col gap-medium">
                {/* State: token generated, picking account */}
                {choosingAccount && !isConnected && (
                    <>
                        <div className="px-small py-extra-small border border-text-success rounded-small">
                            <p className="text-text-success">Autorização recebida</p>
                        </div>

                        {loadingAccounts ? (
                            <p>Buscando contas de anúncio...</p>
                        ) : adAccounts.length > 0 ? (
                            <div className="flex flex-col gap-small">
                                <label htmlFor="adAccountSelect">Selecione a conta de anúncio</label>
                                <select
                                    id="adAccountSelect"
                                    value={selectedAccountId}
                                    onChange={(e) => setSelectedAccountId(e.target.value)}
                                    className="bg-bg-primary border border-bg-tertiary rounded-small px-small py-extra-small text-content"
                                >
                                    {adAccounts.map((acc) => (
                                        <option key={acc.account_id} value={acc.account_id}>
                                            {acc.name} ({acc.account_id})
                                        </option>
                                    ))}
                                </select>
                                <Button
                                    onClickAction={handleSaveAccount}
                                    type="confirm"
                                    size="small"
                                    disabled={savingAccount || !selectedAccountId}
                                >
                                    {savingAccount ? "Salvando..." : "Salvar"}
                                </Button>
                            </div>
                        ) : null}
                    </>
                )}

                {/* State: disconnected */}
                {!choosingAccount && !isConnected && (
                    <>
                        <p>Conecte sua conta do Facebook para acessar dados do Meta Ads</p>
                        <Button
                            onClickAction={handleConnectFacebook}
                            type="confirm"
                            size="small"
                            disabled={isConnecting}
                        >
                            {isConnecting ? "Conectando..." : "Conectar com Facebook"}
                        </Button>
                    </>
                )}

                {/* State: connected */}
                {isConnected && (
                    <>
                        <p className="text-text-success">Conta do Facebook conectada</p>
                        <Button
                            onClickAction={handleDisconnect}
                            type="cancel"
                            size="small"
                            disabled={disconnecting}
                        >
                            {disconnecting ? "Desconectando..." : "Desconectar"}
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
}
