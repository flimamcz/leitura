import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { IconCrown, IconKey, IconTrash, IconX, IconCheck } from '../icons.jsx';

// Painel do super admin: quem está cadastrado, redefinir senhas e apagar
// contas (com todos os dados). Só acessível com papel 'admin'.
export default function Admin() {
  const { user } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState(null); // null = carregando
  const [error, setError] = useState('');
  const [resetFor, setResetFor] = useState(null); // id do usuário em reset de senha
  const [newPassword, setNewPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null); // id aguardando confirmação
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setUsers(await api.adminUsers());
    } catch (err) {
      setError(err.message);
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function resetPassword(target) {
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      toast('A senha precisa ter pelo menos 8 caracteres, com letras e números.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.adminResetPassword(target.id, newPassword);
      toast(`Senha de “${target.username}” redefinida.`, 'success');
      setResetFor(null);
      setNewPassword('');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(target) {
    setBusy(true);
    try {
      await api.adminDeleteUser(target.id);
      toast(`Conta “${target.username}” e todos os dados apagados.`, 'success');
      setConfirmDelete(null);
      await load();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (users === null && !error) return <div className="loading">Carregando contas…</div>;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Administração</h1>
          <p className="muted head-sub">Contas cadastradas no Estante hospedado.</p>
        </div>
      </header>

      {error && <p className="auth-error">{error}</p>}

      <div className="admin-list">
        {(users ?? []).map((u) => {
          const isSelf = u.id === user?.id;
          const isAdminUser = u.role === 'admin';
          return (
            <div className="admin-row" key={u.id}>
              <div className="admin-id">
                <span className="admin-avatar" aria-hidden="true">
                  {u.username.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <div className="admin-name">
                    {u.username}{' '}
                    {isAdminUser && (
                      <span className="admin-badge">
                        <IconCrown size={12} /> admin
                      </span>
                    )}
                    {isSelf && <span className="admin-badge user">você</span>}
                  </div>
                  <div className="admin-mail">{u.email}</div>
                </div>
              </div>

              <div className="admin-meta">
                {u.book_count} {u.book_count === 1 ? 'livro' : 'livros'} ·{' '}
                {u.collection_count} {u.collection_count === 1 ? 'coleção' : 'coleções'} · desde{' '}
                {String(u.created_at).slice(0, 10)}
              </div>

              <div className="admin-actions">
                <button
                  type="button"
                  className="btn btn-ghost admin-action"
                  onClick={() => {
                    setResetFor(resetFor === u.id ? null : u.id);
                    setConfirmDelete(null);
                    setNewPassword('');
                  }}
                >
                  <IconKey size={15} /> Senha
                </button>
                {!isSelf && (
                  <button
                    type="button"
                    className="btn btn-ghost admin-action admin-danger"
                    onClick={() => {
                      setConfirmDelete(confirmDelete === u.id ? null : u.id);
                      setResetFor(null);
                    }}
                  >
                    <IconTrash size={15} /> Apagar
                  </button>
                )}
              </div>

              {resetFor === u.id && (
                <div className="admin-form">
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nova senha (mín. 8, letras e números)"
                    aria-label={`Nova senha de ${u.username}`}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => resetPassword(u)}
                  >
                    <IconCheck size={15} /> Salvar
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setResetFor(null);
                      setNewPassword('');
                    }}
                  >
                    <IconX size={15} />
                  </button>
                </div>
              )}

              {confirmDelete === u.id && (
                <div className="admin-confirm">
                  <span>
                    Apagar a conta <strong>{u.username}</strong> e TODOS os dados dela (livros,
                    sessões, coleções)? Não tem como desfazer.
                  </span>
                  <span className="admin-confirm-btns">
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={busy}
                      onClick={() => deleteUser(u)}
                    >
                      Sim, apagar
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setConfirmDelete(null)}
                    >
                      Cancelar
                    </button>
                  </span>
                </div>
              )}
            </div>
          );
        })}
        {users.length === 0 && !error && <p className="muted">Nenhuma conta por aqui ainda.</p>}
      </div>
    </>
  );
}