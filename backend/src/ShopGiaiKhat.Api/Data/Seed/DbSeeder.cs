using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Seed;

public static class DbSeeder
{
    private const int BcryptWorkFactor = 11;

    public static async Task SeedAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;

        await SeedGeographyAsync(db, cancellationToken);
        await SeedCatalogLookupsAsync(db, cancellationToken);
        await SeedProductsAsync(db, now, cancellationToken);
        await SeedUsersAsync(db, now, cancellationToken);
        await SeedSuppliersAsync(db, now, cancellationToken);
        await SeedVouchersAsync(db, now, cancellationToken);
        await SeedHistoricalOrdersAsync(db, now, cancellationToken);
    }

    private static async Task SeedGeographyAsync(AppDbContext db, CancellationToken ct)
    {
        var provinceData = new (string Code, string Name, string[] Wards)[]
        {
            ("HCM", "TP. Hồ Chí Minh", ["Phường Bến Nghé", "Phường Bến Thành", "Phường Võ Thị Sáu", "Phường Thảo Điền"]),
            ("HN", "Hà Nội", ["Phường Hàng Bài", "Phường Tràng Tiền", "Phường Láng Hạ", "Phường Dịch Vọng"]),
            ("DN", "Đà Nẵng", ["Phường Hải Châu 1", "Phường Thạch Thang", "Phường An Hải Bắc", "Phường Mỹ An"]),
            ("KH", "Khánh Hòa", ["Phường Lộc Thọ", "Phường Xương Huân", "Phường Vĩnh Hải", "Phường Phước Long"]),
            ("CT", "Cần Thơ", ["Phường Ninh Kiều", "Phường Tân An", "Phường An Phú", "Phường Cái Khế"]),
            ("HP", "Hải Phòng", ["Phường Máy Tơ", "Phường Lê Lợi", "Phường Lạch Tray", "Phường Đằng Giang"]),
            ("BD", "Bình Dương", ["Phường Phú Cường", "Phường Hiệp Thành", "Phường Chánh Nghĩa", "Phường Dĩ An"]),
            ("DNa", "Đồng Nai", ["Phường Trung Dũng", "Phường Thống Nhất", "Phường Tân Phong", "Phường Tam Hiệp"]),
            ("LA", "Long An", ["Phường 1", "Phường 2", "Phường 3", "Phường Khánh Hậu"]),
            ("LD", "Lâm Đồng", ["Phường 1", "Phường 2", "Phường 3", "Phường 4"])
        };

        var existingProvinceCodes = (await db.Provinces
            .Select(p => p.Code)
            .ToListAsync(ct))
            .ToHashSet();

        foreach (var (code, name, _) in provinceData)
        {
            if (!existingProvinceCodes.Contains(code))
            {
                db.Provinces.Add(new Province { Code = code, Name = name });
            }
        }
        await db.SaveChangesAsync(ct);

        var provincesByCode = await db.Provinces
            .ToDictionaryAsync(p => p.Code, ct);

        var existingWards = await db.Wards
            .Select(w => new { w.ProvinceId, w.Name })
            .ToListAsync(ct);
        var wardKeySet = existingWards
            .Select(w => $"{w.ProvinceId}:{w.Name}")
            .ToHashSet();

        foreach (var (code, _, wards) in provinceData)
        {
            var province = provincesByCode[code];
            foreach (var wardName in wards)
            {
                var key = $"{province.Id}:{wardName}";
                if (!wardKeySet.Contains(key))
                {
                    db.Wards.Add(new Ward { Name = wardName, ProvinceId = province.Id });
                }
            }
        }
        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedCatalogLookupsAsync(AppDbContext db, CancellationToken ct)
    {
        var countries = new (string Code, string Name)[]
        {
            ("VN", "Việt Nam"),
            ("US", "Hoa Kỳ"),
            ("TH", "Thái Lan"),
            ("JP", "Nhật Bản"),
            ("KR", "Hàn Quốc"),
            ("SG", "Singapore"),
            ("MY", "Malaysia")
        };

        var existingCountryCodes = (await db.Countries.Select(c => c.Code).ToListAsync(ct)).ToHashSet();
        foreach (var (code, name) in countries)
        {
            if (!existingCountryCodes.Contains(code))
            {
                db.Countries.Add(new Country { Code = code, Name = name });
            }
        }
        await db.SaveChangesAsync(ct);

        var brands = new (string Name, string CountryCode)[]
        {
            ("Coca-Cola", "US"),
            ("PepsiCo", "US"),
            ("Tân Hiệp Phát", "VN"),
            ("Red Bull", "TH"),
            ("Suntory", "JP"),
            ("URC", "VN"),
            ("Bidrico", "VN"),
            ("Sanest Khánh Hòa", "VN")
        };

        var existingBrandNames = (await db.Brands.Select(b => b.Name).ToListAsync(ct)).ToHashSet();
        foreach (var (name, countryCode) in brands)
        {
            if (!existingBrandNames.Contains(name))
            {
                db.Brands.Add(new Brand { Name = name, CountryCode = countryCode });
            }
        }
        await db.SaveChangesAsync(ct);

        var groups = new (string Name, string Slug, int DisplayOrder)[]
        {
            ("Nước ngọt có gas", "nuoc-ngot-co-gas", 1),
            ("Nước tăng lực", "nuoc-tang-luc", 2),
            ("Trà đóng chai", "tra-dong-chai", 3),
            ("Nước suối & khoáng", "nuoc-suoi-khoang", 4),
            ("Nước trái cây", "nuoc-trai-cay", 5),
            ("Cà phê lon", "ca-phe-lon", 6),
            ("Nước dinh dưỡng", "nuoc-dinh-duong", 7)
        };

        var existingGroupSlugs = (await db.ProductGroups.Select(g => g.Slug).ToListAsync(ct)).ToHashSet();
        foreach (var (name, slug, order) in groups)
        {
            if (!existingGroupSlugs.Contains(slug))
            {
                db.ProductGroups.Add(new ProductGroup { Name = name, Slug = slug, DisplayOrder = order });
            }
        }
        await db.SaveChangesAsync(ct);

        var groupsBySlug = await db.ProductGroups.ToDictionaryAsync(g => g.Slug, ct);

        var categories = new (string Name, string Slug, string GroupSlug)[]
        {
            ("Cola", "cola", "nuoc-ngot-co-gas"),
            ("Nước ngọt vị chanh", "nuoc-ngot-vi-chanh", "nuoc-ngot-co-gas"),
            ("Soda không đường", "soda-khong-duong", "nuoc-ngot-co-gas"),
            ("Tăng lực lon", "tang-luc-lon", "nuoc-tang-luc"),
            ("Tăng lực vị dâu", "tang-luc-vi-dau", "nuoc-tang-luc"),
            ("Trà xanh", "tra-xanh", "tra-dong-chai"),
            ("Trà ô long", "tra-o-long", "tra-dong-chai"),
            ("Trà sữa đóng chai", "tra-sua-dong-chai", "tra-dong-chai"),
            ("Nước khoáng tinh khiết", "nuoc-khoang-tinh-khiet", "nuoc-suoi-khoang"),
            ("Nước yến sào", "nuoc-yen-sao", "nuoc-dinh-duong"),
            ("Nước cam ép", "nuoc-cam-ep", "nuoc-trai-cay"),
            ("Cà phê sữa lon", "ca-phe-sua-lon", "ca-phe-lon")
        };

        var existingCategorySlugs = (await db.Categories.Select(c => c.Slug).ToListAsync(ct)).ToHashSet();
        foreach (var (name, slug, groupSlug) in categories)
        {
            if (!existingCategorySlugs.Contains(slug))
            {
                db.Categories.Add(new Category
                {
                    Name = name,
                    Slug = slug,
                    ProductGroupId = groupsBySlug[groupSlug].Id
                });
            }
        }
        await db.SaveChangesAsync(ct);

        var units = new[]
        {
            "Lon 330ml",
            "Chai 500ml",
            "Chai 390ml",
            "Chai 1.5L",
            "Lốc 6 lon",
            "Thùng 24 lon",
            "Hộp 250ml"
        };

        var existingUnitNames = (await db.Units.Select(u => u.Name).ToListAsync(ct)).ToHashSet();
        foreach (var unitName in units)
        {
            if (!existingUnitNames.Contains(unitName))
            {
                db.Units.Add(new Unit { Name = unitName });
            }
        }
        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedProductsAsync(AppDbContext db, DateTime now, CancellationToken ct)
    {
        var categories = await db.Categories.ToDictionaryAsync(c => c.Slug, ct);
        var brands = await db.Brands.ToDictionaryAsync(b => b.Name, ct);
        var units = await db.Units.ToDictionaryAsync(u => u.Name, ct);

        var productData = new (
            string Sku,
            string Name,
            string Slug,
            string Description,
            decimal UnitPrice,
            decimal? SalePrice,
            decimal CostPrice,
            int Stock,
            string ImageUrl,
            string CategorySlug,
            string BrandName,
            string UnitName)[]
        {
            ("SGK-COCA-330", "Coca-Cola Original Lon 330ml", "coca-cola-original-lon-330ml",
                "Nước giải khát có gas Coca-Cola vị nguyên bản mát lạnh, sảng khoái tức thì.",
                10000, 9000, 7200, 180, "/uploads/products/Coca_Cola.jpg", "cola", "Coca-Cola", "Lon 330ml"),
            ("SGK-PEPSI-330", "Pepsi Lon 330ml", "pepsi-lon-330ml",
                "Nước ngọt có gas Pepsi đậm vị cola truyền thống, phù hợp dùng kèm bữa ăn.",
                10000, null, 7100, 150, "/uploads/products/Pepsi.jpg", "cola", "PepsiCo", "Lon 330ml"),
            ("SGK-7UP-330", "7Up Vị Chanh Lon 330ml", "7up-vi-chanh-lon-330ml",
                "Nước ngọt có gas 7Up hương chanh tươi mát, thanh nhẹ dễ uống.",
                10000, 9000, 7000, 140, "/uploads/products/7up.jpg", "nuoc-ngot-vi-chanh", "PepsiCo", "Lon 330ml"),
            ("SGK-STING-330", "Sting Dâu Đỏ Chai 330ml", "sting-dau-do-chai-330ml",
                "Nước tăng lực Sting hương dâu đỏ bùng nổ năng lượng với nhân sâm và vitamin B.",
                12000, 11000, 8500, 160, "/uploads/products/stingdau.jpg", "tang-luc-vi-dau", "PepsiCo", "Chai 390ml"),
            ("SGK-REDBULL-250", "Red Bull Thái Lon 250ml", "red-bull-thai-lon-250ml",
                "Nước tăng lực Red Bull nhập khẩu Thái Lan giúp tỉnh táo và tập trung.",
                15000, 14000, 11000, 120, "/uploads/products/Redbull.jpg", "tang-luc-lon", "Red Bull", "Lon 330ml"),
            ("SGK-C2-500", "Trà Xanh C2 Hương Chanh 500ml", "tra-xanh-c2-huong-chanh-500ml",
                "Trà xanh tự nhiên C2 kết hợp vị chanh tươi dịu mát, giải nhiệt nhanh chóng.",
                11000, null, 7800, 130, "/uploads/products/C2.jpg", "tra-xanh", "URC", "Chai 500ml"),
            ("SGK-OLONG-455", "Trà Ô Long TEA+ Plus 500ml", "tra-o-long-tea-plus-500ml",
                "Trà ô long TEA+ Plus chứa OTPP tự nhiên, hỗ trợ thanh lọc cơ thể mỗi ngày.",
                12000, 11000, 8600, 115, "/uploads/products/TraOLong.jpg", "tra-o-long", "Suntory", "Chai 500ml"),
            ("SGK-LATTE-390", "Trà Sữa Kirin Latte 390ml", "tra-sua-kirin-latte-390ml",
                "Trà sữa đóng chai hòa quyện vị trà đen thanh nhẹ cùng sữa tươi béo mịn.",
                14000, null, 9800, 95, "/uploads/products/TraSuaLatte.jpg", "tra-sua-dong-chai", "Suntory", "Chai 390ml"),
            ("SGK-YEN-190", "Nước Yến Sào Sanest Lon 190ml", "nuoc-yen-sao-sanest-lon-190ml",
                "Nước yến sào thiên nhiên bổ dưỡng, thích hợp bồi bổ sức khỏe và làm quà biếu.",
                18000, 16500, 13200, 80, "/uploads/products/NuocYen.jpg", "nuoc-yen-sao", "Sanest Khánh Hòa", "Lon 330ml"),
            ("SGK-SODA-330", "Soda Chanh Bidrico Lon 330ml", "soda-chanh-bidrico-lon-330ml",
                "Nước soda Bidrico không ngọt gắt, lý tưởng để uống lạnh hoặc pha chế mocktail.",
                9000, null, 6200, 100, "/uploads/products/SodaBidrico.jpg", "soda-khong-duong", "Bidrico", "Lon 330ml"),
            ("SGK-COCA-THUNG", "Coca-Cola Thùng 24 Lon 330ml", "coca-cola-thung-24-lon-330ml",
                "Thùng 24 lon Coca-Cola tiện lợi cho gia đình, tiệc tùng và quán ăn.",
                215000, 199000, 168000, 45, "/uploads/products/A.jpg", "cola", "Coca-Cola", "Thùng 24 lon"),
            ("SGK-PEPSI-LOC6", "Pepsi Lốc 6 Lon 330ml", "pepsi-loc-6-lon-330ml",
                "Lốc 6 lon Pepsi tiết kiệm, dễ dàng bảo quản trong tủ lạnh.",
                56000, 52000, 42000, 60, "/uploads/products/B.jpg", "cola", "PepsiCo", "Lốc 6 lon"),
            ("SGK-CAM-500", "Nước Cam Ép Splash 500ml", "nuoc-cam-ep-splash-500ml",
                "Nước cam ép giàu vitamin C, vị chua ngọt cân bằng cho ngày mới năng động.",
                13000, null, 9200, 90, "/uploads/products/C.jpg", "nuoc-cam-ep", "Tân Hiệp Phát", "Chai 500ml"),
            ("SGK-CAFE-250", "Cà Phê Sữa Đá Đóng Lon 250ml", "ca-phe-sua-da-dong-lon-250ml",
                "Cà phê sữa đá đậm đà phong vị Việt Nam, tiện lợi mang theo mọi lúc mọi nơi.",
                15000, 13500, 10500, 75, "/uploads/products/D.jpg", "ca-phe-sua-lon", "Tân Hiệp Phát", "Hộp 250ml")
        };

        var existingSkus = (await db.Products
            .IgnoreQueryFilters()
            .Select(p => p.Sku)
            .ToListAsync(ct))
            .ToHashSet();

        foreach (var item in productData)
        {
            if (existingSkus.Contains(item.Sku))
            {
                continue;
            }

            db.Products.Add(new Product
            {
                Sku = item.Sku,
                Name = item.Name,
                Slug = item.Slug,
                Description = item.Description,
                UnitPrice = item.UnitPrice,
                SalePrice = item.SalePrice,
                CostPrice = item.CostPrice,
                StockQuantity = item.Stock,
                LowStockThreshold = 20,
                ImageUrl = item.ImageUrl,
                Status = ProductStatus.Active,
                CategoryId = categories[item.CategorySlug].Id,
                BrandId = brands[item.BrandName].Id,
                UnitId = units[item.UnitName].Id,
                RowVersion = new byte[8],
                IsDeleted = false,
                CreatedAt = now.AddMonths(-12),
                UpdatedAt = now
            });
        }

        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedUsersAsync(AppDbContext db, DateTime now, CancellationToken ct)
    {
        var defaultWardId = await db.Wards
            .OrderBy(w => w.Id)
            .Select(w => (int?)w.Id)
            .FirstOrDefaultAsync(ct);

        var accounts = new (string Username, string Password, string FullName, string Phone, string Email, UserRole Role, string Address)[]
        {
            ("admin", "Admin@123", "Quản Trị Viên Shop Giải Khát", "0901000001", "admin@shopgiaikhat.vn", UserRole.Admin, "12 Nguyễn Huệ, Quận 1"),
            ("thungan1", "Staff@123", "Nguyễn Minh Thu (Thu ngân)", "0901000002", "thungan1@shopgiaikhat.vn", UserRole.Cashier, "45 Lê Lợi, Quận 1"),
            ("kho1", "Staff@123", "Trần Quốc Bảo (Thủ kho)", "0901000003", "kho1@shopgiaikhat.vn", UserRole.Warehouse, "88 Pasteur, Quận 1"),
            ("khach1", "Customer@123", "Lê Hoàng Anh", "0909888777", "khach1@example.com", UserRole.Customer, "120 Hai Bà Trưng, Quận 1")
        };

        var existingUsernames = (await db.Users
            .IgnoreQueryFilters()
            .Select(u => u.Username)
            .ToListAsync(ct))
            .ToHashSet();

        foreach (var acc in accounts)
        {
            if (existingUsernames.Contains(acc.Username))
            {
                continue;
            }

            db.Users.Add(new User
            {
                Username = acc.Username,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(acc.Password, BcryptWorkFactor),
                FullName = acc.FullName,
                Phone = acc.Phone,
                Email = acc.Email,
                Role = acc.Role,
                Address = acc.Address,
                WardId = defaultWardId,
                IsActive = true,
                IsDeleted = false,
                CreatedAt = now.AddMonths(-12),
                UpdatedAt = now
            });
        }

        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedSuppliersAsync(AppDbContext db, DateTime now, CancellationToken ct)
    {
        if (await db.Suppliers.IgnoreQueryFilters().AnyAsync(ct))
        {
            return;
        }

        var wardIds = await db.Wards.OrderBy(w => w.Id).Take(3).Select(w => w.Id).ToListAsync(ct);

        db.Suppliers.AddRange(
            new Supplier
            {
                Name = "Công ty TNHH Phân phối Nước giải khát Miền Nam",
                Phone = "02838221100",
                Email = "lienhe@ppnuocgiaikhatmn.vn",
                Address = "KCN Tân Bình, TP.HCM",
                WardId = wardIds.ElementAtOrDefault(0),
                IsDeleted = false,
                CreatedAt = now.AddMonths(-12),
                UpdatedAt = now
            },
            new Supplier
            {
                Name = "Đại lý Tổng hợp Đồ uống Hoàng Gia",
                Phone = "02839112233",
                Email = "orders@hoanggiadrinks.vn",
                Address = "210 Điện Biên Phủ, TP.HCM",
                WardId = wardIds.ElementAtOrDefault(1),
                IsDeleted = false,
                CreatedAt = now.AddMonths(-12),
                UpdatedAt = now
            },
            new Supplier
            {
                Name = "Nhà phân phối Suntory & Red Bull Việt Nam",
                Phone = "02837445566",
                Email = "supply@suntoryrb.vn",
                Address = "15 Nguyễn Văn Linh, TP.HCM",
                WardId = wardIds.ElementAtOrDefault(2),
                IsDeleted = false,
                CreatedAt = now.AddMonths(-12),
                UpdatedAt = now
            }
        );

        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedVouchersAsync(AppDbContext db, DateTime now, CancellationToken ct)
    {
        var voucherData = new (
            string Code,
            string Name,
            DiscountType Type,
            decimal Value,
            decimal? MaxDiscount,
            decimal MinOrder,
            int? UsageLimit,
            int UsedCount)[]
        {
            ("TET2026", "Ưu đãi Tết 2026 giảm 10%", DiscountType.Percentage, 10m, 50000m, 150000m, 200, 12),
            ("GIAM15K", "Giảm ngay 15.000đ cho đơn từ 100.000đ", DiscountType.FixedAmount, 15000m, null, 100000m, 500, 24),
            ("FREESHIP", "Hỗ trợ phí giao hàng 20.000đ", DiscountType.FixedAmount, 20000m, null, 80000m, 300, 18)
        };

        var existingCodes = (await db.Vouchers
            .IgnoreQueryFilters()
            .Select(v => v.Code)
            .ToListAsync(ct))
            .ToHashSet();

        foreach (var v in voucherData)
        {
            if (existingCodes.Contains(v.Code))
            {
                continue;
            }

            db.Vouchers.Add(new Voucher
            {
                Code = v.Code,
                Name = v.Name,
                DiscountType = v.Type,
                DiscountValue = v.Value,
                MaxDiscountAmount = v.MaxDiscount,
                MinOrderAmount = v.MinOrder,
                UsageLimit = v.UsageLimit,
                UsageLimitPerUser = 2,
                UsedCount = v.UsedCount,
                StartAt = now.AddMonths(-3),
                EndAt = now.AddMonths(6),
                IsActive = true,
                IsDeleted = false,
                RowVersion = new byte[8],
                CreatedAt = now.AddMonths(-3),
                UpdatedAt = now
            });
        }

        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedHistoricalOrdersAsync(AppDbContext db, DateTime now, CancellationToken ct)
    {
        if (await db.SalesOrders.AnyAsync(ct))
        {
            return;
        }

        var products = await db.Products
            .Include(p => p.Unit)
            .OrderBy(p => p.Id)
            .ToListAsync(ct);

        var customer = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Username == "khach1", ct);
        var cashier = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Username == "thungan1", ct);
        var wardId = await db.Wards.OrderBy(w => w.Id).Select(w => (int?)w.Id).FirstOrDefaultAsync(ct);
        var vouchers = await db.Vouchers.IgnoreQueryFilters().ToDictionaryAsync(v => v.Code, ct);

        if (products.Count == 0 || customer is null || cashier is null)
        {
            return;
        }

        var specs = new (
            string OrderCode,
            SalesChannel Channel,
            OrderStatus Status,
            PaymentMethod Method,
            PaymentStatus PaymentStatus,
            int MonthsAgo,
            int DayOffset,
            string? VoucherCode,
            decimal DiscountAmount,
            decimal ShippingFee,
            string RecipientName,
            string RecipientPhone,
            (string Sku, int Qty)[] Lines)[]
        {
            ("DH20260201-0001", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.COD, PaymentStatus.Paid, 10, 1, null, 0, 20000, "Lê Hoàng Anh", "0909888777", [("SGK-COCA-330", 6), ("SGK-STING-330", 4)]),
            ("DH20260215-0002", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.Cash, PaymentStatus.Paid, 10, 15, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-PEPSI-330", 4), ("SGK-REDBULL-250", 2)]),
            ("DH20260308-0003", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.VietQR, PaymentStatus.Paid, 9, 8, "GIAM15K", 15000, 20000, "Lê Hoàng Anh", "0909888777", [("SGK-COCA-THUNG", 1)]),
            ("DH20260322-0004", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.Cash, PaymentStatus.Paid, 9, 22, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-C2-500", 6), ("SGK-7UP-330", 6)]),
            ("DH20260405-0005", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.COD, PaymentStatus.Paid, 8, 5, "FREESHIP", 20000, 20000, "Phạm Minh Tuấn", "0912345678", [("SGK-PEPSI-LOC6", 2), ("SGK-OLONG-455", 4)]),
            ("DH20260419-0006", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.VietQR, PaymentStatus.Paid, 8, 19, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-REDBULL-250", 6), ("SGK-CAFE-250", 4)]),
            ("DH20260503-0007", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.VNPay, PaymentStatus.Paid, 7, 3, "TET2026", 25000, 20000, "Nguyễn Thị Lan", "0987654321", [("SGK-COCA-THUNG", 1), ("SGK-YEN-190", 4)]),
            ("DH20260518-0008", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.Cash, PaymentStatus.Paid, 7, 18, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-SODA-330", 10), ("SGK-CAM-500", 5)]),
            ("DH20260602-0009", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.COD, PaymentStatus.Paid, 6, 2, "GIAM15K", 15000, 20000, "Lê Hoàng Anh", "0909888777", [("SGK-STING-330", 6), ("SGK-LATTE-390", 4)]),
            ("DH20260620-0010", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.Cash, PaymentStatus.Paid, 6, 20, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-COCA-330", 12), ("SGK-7UP-330", 6)]),
            ("DH20260711-0011", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.VietQR, PaymentStatus.Paid, 5, 11, null, 0, 20000, "Trần Văn Hùng", "0933445566", [("SGK-YEN-190", 6), ("SGK-OLONG-455", 6)]),
            ("DH20260807-0012", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.Cash, PaymentStatus.Paid, 4, 7, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-PEPSI-LOC6", 3), ("SGK-C2-500", 5)]),
            ("DH20260914-0013", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.VNPay, PaymentStatus.Paid, 3, 14, "TET2026", 40000, 0, "Lê Hoàng Anh", "0909888777", [("SGK-COCA-THUNG", 2)]),
            ("DH20261009-0014", SalesChannel.POS, OrderStatus.Completed, PaymentMethod.VietQR, PaymentStatus.Paid, 2, 9, null, 0, 0, "Khách lẻ tại quầy", "0000000000", [("SGK-CAFE-250", 8), ("SGK-LATTE-390", 6)]),
            ("DH20261116-0015", SalesChannel.Online, OrderStatus.Completed, PaymentMethod.COD, PaymentStatus.Paid, 1, 16, "FREESHIP", 20000, 20000, "Lê Hoàng Anh", "0909888777", [("SGK-REDBULL-250", 8), ("SGK-CAM-500", 6)]),
            ("DH20261210-0016", SalesChannel.Online, OrderStatus.Shipping, PaymentMethod.VietQR, PaymentStatus.Paid, 0, -10, "GIAM15K", 15000, 20000, "Lê Hoàng Anh", "0909888777", [("SGK-COCA-THUNG", 1), ("SGK-STING-330", 3)]),
            ("DH20261222-0017", SalesChannel.Online, OrderStatus.Pending, PaymentMethod.COD, PaymentStatus.Pending, 0, -2, null, 0, 20000, "Lê Hoàng Anh", "0909888777", [("SGK-PEPSI-LOC6", 1), ("SGK-OLONG-455", 4)]),
            ("DH20261224-0018", SalesChannel.Online, OrderStatus.Pending, PaymentMethod.VietQR, PaymentStatus.Pending, 0, -1, null, 0, 20000, "Nguyễn Thị Mai", "0977889900", [("SGK-YEN-190", 4), ("SGK-LATTE-390", 4)])
        };

        var productsBySku = products.ToDictionary(p => p.Sku);

        foreach (var spec in specs)
        {
            var createdAt = spec.MonthsAgo == 0
                ? now.AddDays(spec.DayOffset)
                : now.AddMonths(-spec.MonthsAgo).Date.AddDays(spec.DayOffset - 1).AddHours(10);

            var items = new List<SalesOrderItem>();
            decimal subtotal = 0;

            foreach (var (sku, qty) in spec.Lines)
            {
                var product = productsBySku[sku];
                var effectivePrice = product.SalePrice ?? product.UnitPrice;
                var lineTotal = effectivePrice * qty;
                subtotal += lineTotal;

                items.Add(new SalesOrderItem
                {
                    ProductId = product.Id,
                    ProductNameSnapshot = product.Name,
                    UnitNameSnapshot = product.Unit.Name,
                    UnitPriceSnapshot = effectivePrice,
                    CostPriceSnapshot = product.CostPrice,
                    Quantity = qty,
                    LineTotal = lineTotal
                });
            }

            var totalAmount = Math.Max(0, subtotal - spec.DiscountAmount + spec.ShippingFee);
            var isPaid = spec.PaymentStatus == PaymentStatus.Paid;
            var isCompleted = spec.Status == OrderStatus.Completed;
            var voucher = spec.VoucherCode is not null && vouchers.TryGetValue(spec.VoucherCode, out var v) ? v : null;

            decimal? cashReceived = null;
            decimal? changeAmount = null;
            if (spec.Channel == SalesChannel.POS && spec.Method == PaymentMethod.Cash)
            {
                cashReceived = Math.Ceiling(totalAmount / 50000m) * 50000m;
                if (cashReceived < totalAmount)
                {
                    cashReceived = totalAmount;
                }
                changeAmount = cashReceived - totalAmount;
            }

            db.SalesOrders.Add(new SalesOrder
            {
                OrderCode = spec.OrderCode,
                Channel = spec.Channel,
                CustomerId = spec.Channel == SalesChannel.Online ? customer.Id : null,
                StaffId = spec.Channel == SalesChannel.POS ? cashier.Id : null,
                RecipientName = spec.RecipientName,
                RecipientPhone = spec.RecipientPhone,
                ShippingAddress = spec.Channel == SalesChannel.Online ? "120 Hai Bà Trưng, Quận 1, TP.HCM" : null,
                WardId = spec.Channel == SalesChannel.Online ? wardId : null,
                Subtotal = subtotal,
                DiscountAmount = spec.DiscountAmount,
                ShippingFee = spec.ShippingFee,
                TotalAmount = totalAmount,
                VoucherId = voucher?.Id,
                VoucherCodeSnapshot = voucher?.Code,
                PaymentMethod = spec.Method,
                PaymentStatus = spec.PaymentStatus,
                PaymentTransactionRef = isPaid && spec.Method is PaymentMethod.VietQR or PaymentMethod.VNPay
                    ? $"TXN-{spec.OrderCode}"
                    : null,
                PaidAt = isPaid ? createdAt.AddMinutes(10) : null,
                CompletedAt = isCompleted ? createdAt.AddHours(2) : null,
                OrderStatus = spec.Status,
                CashReceived = cashReceived,
                ChangeAmount = changeAmount,
                CreatedAt = createdAt,
                UpdatedAt = isCompleted ? createdAt.AddHours(2) : createdAt,
                Items = items
            });
        }

        await db.SaveChangesAsync(ct);
    }
}
