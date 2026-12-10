"use client";
import {useCallback,useEffect,useState} from "react";
import api from "@/lib/api";
import {toast} from "react-toastify";
type Row={id:number;fullName:string;email:string;role:string};
type Post={id:number;content:string;author:{fullName:string}};
export default function AdminPage(){
 const [users,setUsers]=useState<Row[]>([]),[posts,setPosts]=useState<Post[]>([]),[page,setPage]=useState(0);
 const [stats,setStats]=useState<Record<string,number>>({}),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{
   const [stats,users,feed]=await Promise.all([api<Record<string,number>>("/admin/overview"),api<Row[]>(`/admin/users?page=${page}`),api<{posts:Post[]}>(`/admin/posts?page=${page+1}`)]);
   setStats(stats);setUsers(users);setPosts(feed.posts);setError("");
 }catch(e){setError(e instanceof Error&&e.message!=="Forbidden"?e.message:"Tài khoản không có quyền quản trị hệ thống.");}},[page]);
 useEffect(()=>{void load()},[load]);
 async function role(id:number,role:string){setBusy(true);try{await api(`/admin/users/${id}/role`,{method:"PATCH",body:JSON.stringify({role})});await load();toast.success("Đã cập nhật quyền")}catch(e){toast.error(e instanceof Error?e.message:"Không thể đổi quyền")}finally{setBusy(false)}}
 async function remove(id:number){if(!confirm("Gỡ bài viết này?"))return;setBusy(true);try{await api(`/admin/posts/${id}`,{method:"DELETE"});await load()}catch(e){toast.error(e instanceof Error?e.message:"Không thể gỡ bài")}finally{setBusy(false)}}
 return <div className="container py-4"><h1>Quản trị hệ thống</h1>
 {error?<div className="alert alert-danger" role="alert">{error}</div>:<>
 <div className="row my-4">{Object.entries(stats).map(([key,value])=><div className="col" key={key}><div className="card p-3"><strong>{key==="users"?"Người dùng":key==="posts"?"Bài viết":"Hội thoại"}</strong><span className="fs-2">{value}</span></div></div>)}</div>
 <h2>Quyền người dùng</h2><div className="table-responsive"><table className="table"><thead><tr><th>Tên</th><th>Email</th><th>Quyền</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td>{u.fullName}</td><td>{u.email}</td><td><select aria-label={`Quyền của ${u.fullName}`} disabled={busy} value={u.role} onChange={e=>void role(u.id,e.target.value)}><option value="USER">Thành viên</option><option value="ADMIN">Quản trị viên</option></select></td></tr>)}</tbody></table></div>
 <h2>Kiểm duyệt bài viết</h2>{posts.map(p=><div className="card p-3 mb-2" key={p.id}><strong>{p.author.fullName}</strong><p>{p.content}</p><button className="btn btn-outline-danger align-self-start" disabled={busy} onClick={()=>void remove(p.id)}>Gỡ bài</button></div>)}
 <div className="d-flex gap-3 my-3"><button className="btn btn-secondary" disabled={page===0||busy} onClick={()=>setPage(p=>p-1)}>Trang trước</button><span>Trang {page+1}</span><button className="btn btn-secondary" disabled={busy||(users.length<50&&posts.length<20)} onClick={()=>setPage(p=>p+1)}>Trang sau</button></div></>}
 </div>
}
