import Editor from "@/components/editor";
export default function Home() {
  return (
   <div className="h-screen w-screen bg-gray-100 flex flex-col">
    <Editor document_id="collab-editor"/>
   </div>
  );
}
