# Hợp đồng quản lý công việc

Gọi API qua /api. Kiểm tra kết nối với GET /api/health. Nhóm chốt các ví dụ dưới đây trước khi hai vai trò làm song song.

| Thao tác | Gửi | Nhận |
| --- | --- | --- |
| GET /api/tasks | ?page=1&pageSize=10&status=todo&priority=high | 200 và {"items":[],"total":0,"page":1,"pageSize":10} |
| POST /api/tasks | {"title":"Rà tài liệu","description":"","priority":"high","dueDate":"2027-01-15"} | 201 và bản ghi có id, status todo, version 1 |
| PATCH /api/tasks/{id} | {"status":"doing","version":1} | 200 và bản ghi có version 2 |

Ngày theo YYYY-MM-DD. Trạng thái gồm todo, doing, done. Mức ưu tiên gồm low, medium, high. Lọc trước khi phân trang. Tiêu đề từ 1 đến 200 ký tự sau khi bỏ khoảng trắng hai đầu.

Dữ liệu không hợp lệ trả 400, ví dụ {"code":"VALIDATION_ERROR","field":"title","message":"Nhập tiêu đề công việc."}. ID không tồn tại trả 404. Version cũ trả 409 để giao diện tải lại. Đổi trạng thái và ghi lịch sử trong cùng một giao dịch SQL.

Giao diện dùng mã trường trong lỗi để đưa con trỏ về ô cần sửa và giữ bản nháp. Khi nhận 409, mở bản hiện tại trước khi sửa tiếp. Luồng trạng thái đi lần lượt từ Cần làm, Đang làm đến Hoàn thành.
