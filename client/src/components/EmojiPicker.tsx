"use client";
import {useState} from "react";
const emojis=["😀","😂","😍","🥰","😎","🥳","😊","🥲","😢","😡","👍","👏","❤️","🔥","🎉","✨","🙏","💯","🤝","🚀"];
export default function EmojiPicker({onSelect,disabled=false}:{onSelect:(emoji:string)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false);
 return <span className="position-relative"><button type="button" disabled={disabled} className="btn btn-light" aria-label="Chọn emoji" aria-expanded={open} onClick={()=>setOpen(!open)}>😊</button>
 {open&&<span role="dialog" aria-label="Bảng emoji" className="position-absolute bg-white border rounded shadow p-2" style={{bottom:"100%",left:0,width:240,zIndex:20,display:"grid",gridTemplateColumns:"repeat(5,1fr)"}}>
 {emojis.map(e=><button key={e} type="button" className="btn btn-light" aria-label={e} onClick={()=>{onSelect(e);setOpen(false)}}>{e}</button>)}</span>}</span>;
}
